# Real-time Leaderboard

Um sistema de **uma função só**: receber eventos de pontuação e manter rankings que qualquer pessoa consulta e vê mudar ao vivo. O objetivo do projeto é praticar **system design com escala em mente**: cada decisão abaixo foi pensada para crescer e está registrada com o motivo.

> **Status:** o desenho está fechado e a estrutura de pastas existe. A API hoje é um **mock em memória** que respeita o contrato final, para que o front e os testes de integração possam começar. A implementação real (Postgres, Redis e fila) entra por cima, módulo a módulo.

- **Back-end:** NestJS (controllers, services, repositories, mappers, DTOs)
- **Front-end:** React + Vite
- **Gerenciador de pacotes:** Yarn (workspaces)

---

## 1. Requisitos e metas

**Funcionais**
- Receber um evento de pontuação `(eventId, userId, points, communityIds?, occurredAt?)`.
- Rankings por escopo (global ou comunidade) e por período (semanal, mensal, geral).
- Consultar o top N e a posição de um usuário.
- Atualização ao vivo para quem está com o ranking aberto.

**Metas de escala (alvos de projeto, ainda não medidos)**

| Meta | Valor |
|---|---|
| Usuários | 10 milhões, 25% ativos por dia |
| Eventos de pontuação | ~5 mil/s no pico |
| Leituras de ranking | ~100 mil/s no pico |
| Evento até o ranking | < 1 s (p99) |
| Leitura do top N | < 20 ms |
| Integridade | nenhum ponto perdido ou contado 2× |

**Contas rápidas**
- Eventos: ~12,5 mi/dia × ~100 B ≈ 1,2 GB/dia → particionar por mês.
- Memória do ranking: ~100 B por membro de sorted set. Cada evento soma em `1 + 2 × (1 + k)` boards (geral, semanal e mensal, no global e em `k` comunidades). Com `k = 3`, são 9 escritas no Redis por evento.
- Conclusão: a escrita é moderada e a **leitura e a amplificação de escrita** são o que pesa.

---

## 2. Whiteboards

### 2.1 Visão geral

```mermaid
flowchart LR
    P["Produtores"] -->|"POST /score-events<br/>202 Accepted"| API["API NestJS<br/>controller + service"]
    API -->|"enfileira<br/>jobId = eventId"| Q[("Fila<br/>BullMQ")]
    Q -->|"consome"| W["Worker<br/>idempotente"]
    W -->|"1 INSERT ON CONFLICT"| PG[("Postgres<br/>fonte da verdade")]
    W -->|"2 Lua: SET NX + ZINCRBY"| R[("Redis<br/>sorted sets")]
    W -->|"3 PUBLISH"| R
    R -.->|"Pub/Sub"| S["Stream service<br/>agrupa por intervalo"]
    S -->|"SSE: top N"| C["Cliente React"]
    C -->|"GET top / posição"| RA["API de leitura"]
    RA -->|"ZREVRANGE / ZREVRANK"| R
    PG -.->|"rebuild por replay"| R
```

Escrita à esquerda, leitura embaixo. O Redis é o único lugar que a leitura toca. O Postgres só é lido para reconstruir o ranking.

### 2.2 Caminho de escrita

```mermaid
sequenceDiagram
    autonumber
    participant P as Produtor
    participant A as API
    participant Q as Fila
    participant W as Worker
    participant PG as Postgres
    participant R as Redis
    P->>A: POST /score-events
    A->>Q: add(job, jobId = eventId)
    A-->>P: 202 queued
    Q->>W: entrega o job (pelo menos 1 vez)
    W->>PG: INSERT ... ON CONFLICT DO NOTHING
    W->>R: EVAL Lua (SET NX dedupe + ZINCRBY nos boards)
    R-->>W: 1 aplicou / 0 duplicado
    W->>R: PUBLISH boards atualizados
```

A API responde `202` assim que o evento entra na fila. Ela não toca em ranking, então a latência de ingestão não depende do Redis nem do Postgres.

### 2.3 Falhas e idempotência

```mermaid
flowchart TD
    A["Job entregue ao worker"] --> B["1 INSERT no Postgres<br/>(idempotente)"]
    B -->|"falhou"| RT["job volta à fila"]
    B -->|"inseriu ou já existia"| C["2 Script Lua no Redis<br/>SET NX dedupe + ZINCRBY"]
    C -->|"falhou ou crash"| RT
    C -->|"retornou 1"| E["3 PUBLISH"]
    C -->|"retornou 0 (duplicado)"| E
    E -->|"falhou"| RT
    E --> F["job concluído"]
    RT --> A
```

Cada passo é seguro de repetir, então a regra é simples: **se qualquer coisa falhar, o job inteiro volta à fila.** Um crash entre o passo 1 e o 2 não perde o ponto, porque a reentrega repete o passo 1 (sem efeito) e executa o 2. Um crash depois do 2 não duplica, porque o `SET NX` no Redis recusa a segunda soma.

### 2.4 Tempo real sem tempestade

```mermaid
sequenceDiagram
    participant C as Cliente
    participant S as Stream service
    participant R as Redis
    C->>S: GET /stream (SSE)
    S->>R: ZREVRANGE (snapshot inicial)
    S-->>C: evento com o top N
    loop a cada intervalo (ex.: 1 s)
        R-->>S: Pub/Sub marca boards como alterados
        S->>R: ZREVRANGE só nos boards alterados
        S-->>C: novo top N
    end
```

Em vez de uma mensagem por pontuação para cada inscrito (atualizações/s × inscritos), o servidor agrupa as mudanças e envia no máximo um snapshot por board por intervalo (inscritos / intervalo).

### 2.5 Como o ranking mora no Redis

```mermaid
flowchart TB
    E["1 evento<br/>user ana, 10 pts, comunidades c1 e c2"] --> G
    E --> C1
    E --> C2
    subgraph G["escopo global"]
        G1["lb:global:weekly:2026-W49"]
        G2["lb:global:monthly:2026-12"]
        G3["lb:global:all-time:all"]
    end
    subgraph C1["escopo community:c1"]
        A1["lb:community:c1:weekly:2026-W49"]
        A2["lb:community:c1:monthly:2026-12"]
        A3["lb:community:c1:all-time:all"]
    end
    subgraph C2["escopo community:c2"]
        B1["lb:community:c2:weekly:2026-W49"]
        B2["lb:community:c2:monthly:2026-12"]
        B3["lb:community:c2:all-time:all"]
    end
```

Cada chave é um **sorted set** (`membro = userId`, `score = pontos`). O período está no nome da chave: quando a semana vira, uma chave nova começa a receber, e a antiga ganha `EXPIRE` depois do snapshot. Não existe operação de "zerar o ranking".

### 2.6 Evolução: board gigante fatiado

```mermaid
flowchart LR
    subgraph H["Hoje: um sorted set"]
        W1["Workers"] ==>|"100% das escritas"| N1["Nó A<br/>lb:global:weekly"]
        N2["Nó B ocioso"]
        N3["Nó C ocioso"]
    end
    subgraph F["Evolução: fatiado por hash"]
        W2["Workers"] -->|"hash(user) % 3"| S0["Nó A: shard s0"]
        W2 --> S1["Nó B: shard s1"]
        W2 --> S2["Nó C: shard s2"]
    end
```

Um sorted set vive em um nó só, então um board global com milhões de membros concentra todas as escritas ali. Fatiar por hash resolve a escrita, mas move o custo para a leitura: o top N mescla o top N de cada shard, e a posição exata de um usuário vira a soma de `ZCOUNT` nos shards. Só vale a complexidade depois que o teste de carga mostrar o nó quente.

---

## 3. Decisões técnicas

| # | Decisão | Alternativas consideradas | Por quê |
|---|---|---|---|
| 1 | **Postgres é a fonte da verdade; Redis é derivado** | Só Redis | O Redis pode perder dados. Com o log de eventos no Postgres, qualquer ranking é reconstruível por replay. |
| 2 | **Redis sorted sets para o ranking** | `ORDER BY` + `SUM` no Postgres | `ZINCRBY`, `ZREVRANGE` e `ZREVRANK` custam O(log N). O `SUM` sobre milhões de linhas não cabe na meta de 20 ms. |
| 3 | **Fila de tarefas BullMQ (Redis)** | Kafka/Redpanda, RabbitMQ, SQS | O requisito é "aplicar este evento, com retentativa", sem replay longo nem ordem por usuário. BullMQ já roda no mesmo Redis e sobe com um container. Kafka entra se surgirem replay longo, vários consumidores ou vazão acima do Redis. |
| 4 | **Idempotência em dois passos** (Postgres `ON CONFLICT DO NOTHING` + Redis Lua `SET NX` e `ZINCRBY` atômicos) | Só chave única no Postgres | Só o Postgres perde um ponto se o worker cair entre gravar e pontuar. Com os dois passos idempotentes, repetir o job inteiro é sempre seguro. |
| 5 | **SSE para o tempo real** | WebSocket, long polling | O fluxo é só servidor → cliente. SSE é HTTP puro, reconecta sozinho e passa por proxies. WebSocket só compensa se o cliente também enviar mensagens frequentes. |
| 6 | **Pub/Sub do Redis + envio agrupado por intervalo** | Uma mensagem por pontuação | Reduz as mensagens de `atualizações × inscritos` para `inscritos / intervalo`. |
| 7 | **Janela do período na chave do Redis** | Job que zera o board | Elimina uma classe inteira de bugs de virada de período. |
| 8 | **Janelas em UTC, semana ISO 8601** | Fuso local | Evita ambiguidade entre servidores e regiões. |
| 9 | **A API responde 202 e não toca no ranking** | Gravar síncrono | Isola a ingestão da latência dos bancos e permite absorver picos na fila. |
| 10 | **Sem ORM: SQL direto com `pg` nos repositories** | TypeORM, Prisma | Poucas tabelas e queries simples. O SQL explícito deixa visível o que cada repository faz. |
| 11 | **Um sorted set por board até medir** | Fatiar desde o início | Otimizar antes de medir complica leitura e posição exata sem evidência. |
| 12 | **Yarn workspaces (monorepo)** | Repositórios separados | Contrato e tipos próximos, uma instalação, um lugar para rodar tudo. |

**Limitações conhecidas (a evoluir)**
- **Empate:** o Redis desempata por ordem lexicográfica do `userId`. Um desempate por "quem chegou primeiro" exige um score composto.
- **Tempo real:** o stream envia o snapshot do top N, não um diff.
- **Redis Cluster:** o script Lua usa várias chaves, que precisam estar no mesmo slot (hash tags) ou ser divididas por nó.
- **Backpressure:** a API ainda não devolve `429` quando a fila acumula.
- **Reconciliação:** falta um job que compare uma amostra do Redis com o Postgres.

---

## 4. Estrutura do código

O back-end segue camadas explícitas dentro de cada módulo:

```
apps/
  api/
    db/                          # migrações SQL
    src/
      config/                    # configuração tipada (env)
      infra/
        database/                # pool do Postgres
        redis/                   # cliente do Redis
      modules/
        leaderboard/
          controllers/           # HTTP: validam entrada e devolvem DTOs
          services/              # regras de negócio
          repositories/          # acesso a dados (Redis)
          mappers/               # entidade <-> DTO <-> linha de banco
          dtos/                  # contratos de entrada e saída
        score-events/
          controllers/
          services/
          repositories/          # acesso a dados (Postgres)
          mappers/
          dtos/
      mock/                      # API mock provisória (será removida)
  web/
    src/
      api/                       # chamadas HTTP e SSE
      hooks/                     # estado e efeitos
      components/                # interface
```

**Regras de cada camada**
- **Controller:** só HTTP. Valida a entrada (DTO) e chama o service. Não tem regra de negócio.
- **Service:** orquestra o caso de uso. Não conhece HTTP nem SQL.
- **Repository:** único lugar que fala com Postgres ou Redis.
- **Mapper:** converte entre DTO, entidade de domínio e linha de banco, para que nenhuma camada vaze o formato da outra.
- **DTO:** contrato público. Classes com validação na entrada, tipos simples na saída.

---

## 5. Contrato da API

Prefixo `/api`. O escopo é `global` ou `community:<id>`; o período é `weekly`, `monthly` ou `all-time`.

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/score-events` | Registra um evento. Responde `202` com `{ eventId, status: "queued" }`. |
| `GET` | `/leaderboards/:scope/:period/top?limit=10` | Top N do board. |
| `GET` | `/leaderboards/:scope/:period/users/:userId` | Posição e pontuação de um usuário. |
| `GET` | `/leaderboards/:scope/:period/stream` | SSE com o top N atualizado. |
| `POST` | `/simulator/burst` | Gera uma rajada de eventos aleatórios (só para testes). |
| `GET` | `/health` | Estado do serviço. |

```bash
curl -X POST localhost:3100/api/score-events \
  -H 'content-type: application/json' \
  -d '{"eventId":"e1","userId":"ana","points":50,"communityIds":["c1"]}'

curl "localhost:3100/api/leaderboards/global/weekly/top?limit=5"
```

---

## 6. Como rodar

Requisitos: Node 22+ e Yarn 1.

```bash
yarn install
yarn dev:api     # API mock em http://localhost:3100
yarn dev:web     # front em http://localhost:5173 (proxy de /api para a API)
```

Para a implementação real, suba o Postgres e o Redis:

```bash
yarn infra:up    # Postgres em 5433 e Redis em 6380
```

---

## 7. Roteiro

- [x] Desenho do sistema e decisões
- [x] Estrutura de pastas e API mock com o contrato final
- [ ] Postgres: tabela `score_events` e repository
- [ ] Redis: sorted sets, script Lua e repository
- [ ] Fila e worker idempotente
- [ ] Stream SSE com envio agrupado
- [ ] Interface React (ranking, seletor de board, simulador)
- [ ] Teste de carga (k6) e calibragem das metas
- [ ] Falhas induzidas (derrubar Redis e worker, reenviar lote)
- [ ] Board global fatiado em shards
