# Real-time Leaderboard: jogos mais jogados agora

Um ranking em tempo real de **jogos por número de jogadores ativos agora**, no estilo do Steam Charts:

```
Mais jogados agora
1. Counter-Strike 2     1.000.000
2. Rust                   500.000
3. Dota 2                 420.000
```

O projeto é um exercício de **system design com escala em mente**: cada decisão abaixo foi pensada para crescer e está registrada com o motivo.

> **Status:** o desenho está fechado e a estrutura de pastas existe. A API hoje é um **mock em memória** (jogos e números fictícios) que respeita o contrato final, para que o front possa começar. A implementação real (Redis, jobs e Postgres) entra por cima, módulo a módulo.

- **Back-end:** NestJS (controllers, services, repositories, mappers, DTOs)
- **Front-end:** React + Vite
- **Gerenciador de pacotes:** Yarn (workspaces)

---

## 1. A ideia

Cada jogador, enquanto joga, manda um sinal de "estou jogando o jogo X" a cada ~30 segundos (um *heartbeat*). O sistema guarda quem mandou sinal recentemente em cada jogo, conta quantos estão ativos e ordena os jogos pela contagem.

Dois pontos tornam esse problema diferente de um ranking de pontos:

| | Ranking de pontos | Jogadores ativos agora |
|---|---|---|
| O valor | Só sobe (acumula) | **Sobe e desce**: quem para de jogar deixa de contar |
| Evento | "ganhou N pontos" | "estou aqui" (repetido a cada ~30 s) |
| Dado | Permanente | **Efêmero**: expira sozinho |
| Repetir o evento | Precisa de cuidado (contaria 2×) | Inofensivo (só renova o horário) |

Como ninguém avisa que saiu (fechou o jogo, caiu a internet), **"ativo" significa "deu sinal nos últimos 60 segundos"**. Quem some deixa de contar sozinho.

---

## 2. Requisitos e metas

**Funcionais**
- Receber o sinal de um jogador em um jogo.
- Listar os jogos mais jogados agora (top N) e consultar um jogo (jogadores agora, posição, pico de 24 h).
- Atualização ao vivo para quem está com o ranking aberto.

**Metas de escala (alvos de projeto, ainda não medidos)**

| Meta | Valor |
|---|---|
| Jogadores simultâneos (todos os jogos) | 3 milhões |
| Jogos no catálogo | 150 mil (escala Steam) |
| Sinais (heartbeats) | ~100 mil/s (3 mi ÷ 30 s) |
| Leituras do ranking | ~50 mil/s no pico |
| Atraso entre o jogador entrar e a contagem | < 2 s |
| Leitura do top N | < 20 ms |

**Contas rápidas**
- Memória: ~100 B por jogador ativo no Redis → 3 mi × 100 B ≈ 300 MB.
- Um jogo grande (1 milhão de jogadores) é um único conjunto de 1 milhão de membros. Esse é o ponto quente do sistema.
- O volume de escrita é o dobro do usual para um ranking, mas cada escrita é barata e **pode ser perdida sem dano**: o próximo sinal chega em 30 s.

---

## 3. Whiteboards

### 3.1 Visão geral

```mermaid
flowchart LR
    J["Jogadores<br/>(clientes de jogo)"] -->|"POST /heartbeats<br/>a cada 30 s"| API["API NestJS<br/>controller + service"]
    API -->|"ZADD players:gameId<br/>agora userId"| R[("Redis")]
    JOB["Job de contagem<br/>a cada 1 s"] -->|"1 remove expirados<br/>2 conta ativos"| R
    JOB -->|"3 ZADD ranking:now<br/>contagem jogo"| R
    JOB -.->|"a cada minuto"| PG[("Postgres<br/>catálogo + amostras")]
    R -->|"ZREVRANGE ranking:now"| S["Stream service<br/>1 leitura/s por instância"]
    S -->|"SSE: top N"| C["Cliente React"]
    C -->|"GET /games/ranking"| RA["API de leitura"]
    RA --> R
```

Não há fila no caminho do sinal: o `ZADD` é barato, idempotente e pode ser perdido sem prejuízo, então a API escreve direto no Redis (veja a decisão 4).

### 3.2 O sinal de um jogador

```mermaid
sequenceDiagram
    autonumber
    participant J as Jogador
    participant A as API
    participant R as Redis
    J->>A: POST /heartbeats (lote de userId + gameId)
    A->>A: valida o DTO
    A->>R: pipeline: um ZADD por jogo com todos os jogadores do lote
    A-->>J: 202 Accepted
    Note over J,R: 30 s depois, o mesmo sinal chega de novo e só renova o horário
```

Repetir o sinal não acumula nada: o `ZADD` sobrescreve o horário do mesmo jogador.

### 3.3 Contar quem está ativo

```mermaid
flowchart TD
    T["Tick a cada 1 s"] --> L["Pega o lock<br/>SET NX EX (só uma instância conta)"]
    L -->|"não pegou"| X["outra instância conta"]
    L -->|"pegou"| G["Para cada jogo ativo<br/>(conjunto games:active)"]
    G --> E["ZREMRANGEBYSCORE players:game<br/>0 até agora menos 60 s"]
    E --> C["ZCARD players:game"]
    C --> W["ZADD ranking:now<br/>contagem jogo"]
    W --> P["atualiza o pico<br/>do dia se maior"]
```

A limpeza é explícita porque o Redis expira chaves, mas **não expira membros de dentro de um sorted set**. Tudo é enviado em um pipeline. Como só os jogos ativos entram na contagem, o custo acompanha os jogos que têm gente jogando, e não o tamanho do catálogo.

### 3.4 Como os dados moram no Redis

```mermaid
flowchart TB
    subgraph Presenca["Quem está ativo (um conjunto por jogo)"]
        P1["players:cs2<br/>u9 → 1733130001<br/>u14 → 1733130020<br/>..."]
        P2["players:rust<br/>u3 → 1733130012<br/>..."]
    end
    subgraph Ranking["Ranking dos jogos"]
        R1["ranking:now<br/>cs2 → 1.000.000<br/>rust → 500.000<br/>dota2 → 420.000"]
    end
    Presenca -->|"job conta e grava"| Ranking
```

- `players:{gameId}`: sorted set com `membro = userId` e `score = horário do último sinal`.
- `ranking:now`: sorted set com `membro = gameId` e `score = jogadores ativos`.

### 3.5 Tempo real

```mermaid
sequenceDiagram
    participant C as Cliente
    participant S as Stream service
    participant R as Redis
    C->>S: GET /games/ranking/stream (SSE)
    S-->>C: top N atual
    loop a cada 1 s (uma leitura por instância)
        S->>R: ZREVRANGE ranking:now
        S-->>C: top N (para todos os clientes da instância)
    end
```

O ranking muda a cada segundo de qualquer forma, então não há ganho em avisar por Pub/Sub: cada instância lê o Redis uma vez por segundo e divide o resultado entre todos os seus clientes conectados. O custo é **proporcional às instâncias**, e não aos espectadores.

### 3.6 Escala: o jogo gigante

```mermaid
flowchart LR
    subgraph H["Hoje: um conjunto por jogo"]
        A1["players:cs2<br/>1.000.000 membros<br/>(um único nó)"]
    end
    subgraph F["Evolução: fatiado por hash"]
        B0["players:cs2:s0"]
        B1["players:cs2:s1"]
        B2["players:cs2:s2"]
        B3["players:cs2:s3"]
    end
    subgraph HL["Alternativa: HyperLogLog"]
        C1["hll:cs2:minuto<br/>~12 KB por janela"]
    end
```

- **Fatiar** (`hash(userId) % N`): divide a escrita e a limpeza entre nós. A contagem passa a ser a soma de `ZCARD` dos shards.
- **HyperLogLog**: memória fixa (~12 KB por jogo por minuto), erro de ~1%, e a contagem ativa é a união das últimas janelas de 1 minuto. Em troca, **não dá para listar quem está jogando**, e a contagem arredonda.

Qualquer uma das duas só entra depois que o teste de carga mostrar o gargalo.

### 3.7 Falhas

```mermaid
flowchart TD
    F1["Redis perde todos os dados"] --> R1["ranking zerado"]
    R1 --> R2["cada jogador reaparece<br/>no próximo sinal (até 30 s)"]
    R2 --> R3["o ranking se refaz sozinho"]
    F2["Job de contagem para"] --> S1["ranking congela<br/>(números ficam velhos)"]
    S1 --> S2["outra instância pega o lock<br/>e retoma"]
    F3["Instância da API cai"] --> T1["SSE reconecta sozinho<br/>em outra instância"]
```

Como o estado é efêmero e os jogadores o reconstroem com o próximo sinal, **perder o Redis não é catastrófico**: o sistema se recupera em até um intervalo de sinal.

---

## 4. Decisões técnicas

| # | Decisão | Alternativas consideradas | Por quê |
|---|---|---|---|
| 1 | **Sorted set por jogo, com o horário do último sinal como score** | Chave com TTL por jogador; HyperLogLog | Permite expirar por faixa de tempo, contar com `ZCARD` e listar quem está jogando. Uma chave por jogador com TTL gera milhões de chaves e é caro de contar. |
| 2 | **Heartbeat a cada 30 s e janela de 60 s** | Janelas menores | Tolera um sinal perdido sem derrubar o jogador da contagem. Janela menor deixa a contagem mais "ao vivo", mas oscila mais. |
| 3 | **Contagem por job periódico (1 s)** | Recontar a cada sinal | Recontar a cada sinal multiplicaria a escrita por ~100 mil/s. O job limita o custo ao número de jogos ativos, não ao número de jogadores. |
| 4 | **Sem fila no caminho do sinal** (a API escreve direto no Redis) | BullMQ, Kafka | O `ZADD` é idempotente, barato e pode ser perdido sem dano (o próximo vem em 30 s). Uma fila só acrescentaria latência e custo. Ela voltaria se o sinal passasse a disparar efeitos que não podem se perder. |
| 5 | **Ranking em um sorted set `ranking:now`** | Ordenar na leitura | `ZREVRANGE` entrega o top N em O(log N + N) e atende a meta de 20 ms. |
| 6 | **SSE com leitura única por instância a cada segundo** | WebSocket, Pub/Sub, long polling | O fluxo é só servidor → cliente. Como o ranking muda a cada segundo, avisar por Pub/Sub não traz ganho, e o custo no Redis fica proporcional às instâncias. |
| 7 | **Lock no Redis que a mesma instância renova a cada tick** (script Lua: renova se for o dono, cria se estiver livre) | `SET NX EX` simples; uma instância dedicada | Uma instância fica como líder enquanto estiver viva, e as outras assumem quando o lock expira. Evita contar em dobro sem precisar de um processo à parte. Medido: com TTL de 2 s, a outra instância assumiu em 2,3 s depois de um `SIGKILL` na líder. |
| 8 | **Postgres só para catálogo e amostras** | Postgres como fonte da verdade | O estado de presença é efêmero e se refaz sozinho. O Postgres guarda os jogos e a contagem por minuto (para o pico de 24 h e gráficos). |
| 9 | **O job conta só os jogos ativos** (conjunto `games:active`, preenchido pelos heartbeats) | Contar todo o catálogo a cada tick | Com 150 mil jogos, contar todos a cada segundo seriam ~300 mil comandos por segundo, e a maioria dos jogos tem 0 a 10 jogadores. Só os ativos entram, e quem chega a zero sai do conjunto e do ranking. Medido com 150 mil jogos ativos ao mesmo tempo (pior caso, um jogador por jogo): ~0,7 s por passada completa, com um pico de 1,2 s. |
| 16 | **Contar e limpar em um script Lua, em blocos de 1000 jogos, lendo `games:active` com `SSCAN`** | Comandos soltos em pipeline; `SMEMBERS` | Sem o script há uma corrida: se chega um sinal entre o `ZCARD` zerado e o `SREM`, o jogo sai do conjunto com um jogador dentro e só volta no próximo sinal. O script torna "contar e limpar" atômico. O `SSCAN` evita travar o Redis lendo 150 mil membros de uma vez. |
| 17 | **Ranking servido de um snapshot do top 100 em memória, atualizado a cada `STREAM_INTERVAL_MS`**, usado por `GET /games/ranking`, pelo SSE e pelo detalhe dos jogos do top | Ler o Redis a cada requisição | O custo no Redis passa a depender do tempo e do número de instâncias, e não do tráfego. Medido: 3000 requisições HTTP geraram 11 `ZREVRANGE`; 200 clientes SSE conectados, 14 em 6 s. Os nomes vêm do cache de nomes, e não do Postgres. |
| 10 | **Sem ORM: SQL direto com `pg`** | TypeORM, Prisma | Poucas tabelas e queries simples. O SQL explícito deixa visível o que cada repository faz. |
| 11 | **Yarn workspaces (monorepo)** | Repositórios separados | Contrato e tipos próximos, uma instalação, um lugar para rodar tudo. |
| 12 | **Sinais em lote (até 1000 por requisição) e um `ZADD` por jogo em `pipeline`** | Uma requisição por sinal | Reduz as idas ao Redis de uma por jogador para uma por jogo do lote. Um servidor de jogo manda os sinais de todos os seus jogadores de uma vez. |
| 13 | **Só os IDs dos jogos em memória, com refresh incremental** (cursor por `updated_at` + `game_id`, páginas de 5 mil, margem de 5 s) | Consultar o banco por sinal; guardar o catálogo inteiro; checar no Redis | Validar um lote custa uma consulta num `Set` por jogo distinto, sem I/O. Medido com 150 mil jogos: carga inicial em 1,3 s, ~66 MB a mais de memória, e o refresh seguinte não relê nada. O nome do jogo fica no Postgres. Para a casa dos milhões, a saída é `SMISMEMBER` no Redis (uma chamada por lote) ou um filtro de Bloom. |
| 15 | **`GET /games` paginado por cursor (`game_id`) e com busca por prefixo, direto do Postgres** | Devolver a lista inteira da memória | Com 150 mil jogos a lista não cabe numa resposta. Índices em `game_id` e em `lower(name)` mantêm a página em ~2 ms e a busca em ~20 ms. |
| 14 | **Lote parcial: aceita os jogos conhecidos e devolve os desconhecidos em `rejectedGameIds`** | Rejeitar o lote inteiro | Um `gameId` errado não derruba 999 sinais válidos, e o erro continua visível. Se nenhum jogo do lote existir, responde `422`. |

**Limitações conhecidas (a evoluir)**
- **Autenticação:** qualquer um pode mandar sinal em nome de qualquer jogador e cadastrar jogos. Falta validar quem envia.
- **Catálogo entre instâncias:** um jogo criado em uma instância aparece nas outras em até o intervalo de renovação (30 s). Uma invalidação por Pub/Sub encurtaria isso.
- **Remoção de jogos:** o refresh incremental só enxerga criações e alterações. Para remover, seria preciso um campo `deleted_at` (tombstone).
- **Jogo muito grande:** um conjunto único com 1 milhão de membros concentra a escrita e a limpeza em um nó (veja o whiteboard 3.6).
- **Redis Cluster:** o script de contagem acessa várias chaves `players:*`, que caem em slots diferentes. Em Cluster seria preciso agrupar por slot (hash tags) ou dividir o trabalho por nó.
- **Frescor do ranking:** um sinal leva até `COUNT_INTERVAL_MS` para entrar na contagem e até `STREAM_INTERVAL_MS` para chegar ao snapshot, ou seja, ~2 s com os padrões.
- **Detalhe fora do top 100:** `GET /games/:gameId` de um jogo que não está no snapshot faz um `ZSCORE` e um `ZREVRANK` no Redis por requisição. Um jogo popular fora do top 100 não é a regra, mas teria de ganhar cache.
- **SSE:** cada cliente recebe um frame completo do top N por intervalo, serializado por conexão. Com centenas de milhares de conexões por instância, vale serializar uma vez por limite e enviar só o diff.
- **Pico de 24 h:** o detalhe do jogo ainda não traz o pico, que depende das amostras por minuto no Postgres.
- **Margem da contagem:** com 150 mil jogos ativos a passada leva ~0,7 s, e um pico passou de 1 s. Para ir além, dá para processar blocos em paralelo ou dividir os jogos entre instâncias.
- **Precisão:** a contagem tem até 1 a 2 s de atraso e a janela de 60 s faz o número cair com atraso quando muita gente sai ao mesmo tempo.
- **Um jogador em dois jogos:** conta nos dois.

---

## 5. Estrutura do código

O back-end segue camadas explícitas dentro de cada módulo:

```
apps/
  api/
    db/                          # migrações SQL (catálogo e amostras)
    src/
      config/                    # configuração tipada (env)
      infra/
        database/                # pool do Postgres
        redis/                   # cliente do Redis
      modules/
        heartbeats/              # recebe o sinal "estou jogando X"
          controllers/           # HTTP: valida a entrada e devolve DTOs
          services/              # regras do caso de uso
          repositories/          # acesso ao Redis (players:{gameId})
          mappers/               # DTO <-> entidade
          dtos/                  # contratos de entrada e saída
        leaderboard/             # ranking dos jogos
          controllers/           # GET ranking e SSE
          services/              # top N e stream
          repositories/          # acesso a ranking:now e às amostras
          mappers/
          dtos/
          jobs/                  # job de contagem a cada segundo
        games/                   # catálogo de jogos
          controllers/
          services/
          repositories/          # acesso ao Postgres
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
- **Controller:** só HTTP. Valida a entrada (DTO) e chama o service. Sem regra de negócio.
- **Service:** orquestra o caso de uso. Não conhece HTTP nem Redis.
- **Repository:** único lugar que fala com Redis ou Postgres.
- **Mapper:** converte entre DTO, entidade de domínio e formato de armazenamento, para nenhuma camada vazar o formato da outra.
- **DTO:** contrato público. Classes com validação na entrada, tipos simples na saída.
- **Job:** tarefa agendada. Usa services e repositories e não expõe HTTP.

---

## 6. Contrato da API

Prefixo `/api`. Os jogos e números da API mock são **fictícios**.

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/heartbeats` | Lote de sinais `{ heartbeats: [{ userId, gameId }] }`, de 1 a 1000 por requisição. Responde `202` com `{ accepted, rejectedGameIds }`, ou `422` se nenhum jogo do lote existir. |
| `GET` | `/games?limit=20&after=<gameId>&search=<prefixo>` | Catálogo paginado por cursor: `{ items: [{ gameId, name }], nextCursor }`. `limit` vai de 1 a 100. |
| `POST` | `/games` | Cadastra um jogo `{ gameId, name }`. Responde `201`, ou `409` se já existir. |
| `GET` | `/games/ranking?limit=10` | Jogos mais jogados agora: `{ entries: [{ rank, gameId, name, players }] }`. `limit` vai de 1 a 100. |
| `GET` | `/games/ranking/stream?limit=10` | SSE com o mesmo formato, enviado a cada `STREAM_INTERVAL_MS`. |
| `GET` | `/games/:gameId` | Um jogo: `{ gameId, name, players, rank }`. `rank` é `null` se ninguém está jogando; `404` se o jogo não existe. |
| `POST` | `/simulator/burst` | Simulador da API mock (só para testes). Ainda não alimenta o ranking real. |
| `GET` | `/health` | Estado do serviço. |

```bash
curl -X POST localhost:3100/api/heartbeats \
  -H 'content-type: application/json' \
  -d '{"heartbeats":[{"userId":"u9","gameId":"cs2"},{"userId":"u3","gameId":"rust"}]}'

curl "localhost:3100/api/games/ranking?limit=5"
curl localhost:3100/api/games/cs2
```

---

## 7. Como rodar

Requisitos: Node 22+ e Yarn 1.

```bash
yarn install
yarn infra:up    # Postgres em 5460 e Redis em 6390
yarn dev:api     # API em http://localhost:3100
yarn dev:web     # front em http://localhost:5173 (proxy de /api para a API)
```

A API precisa do Postgres e do Redis no ar. As migrações em `apps/api/db/*.sql` rodam sozinhas na primeira vez que o Postgres sobe (e carregam 10 jogos de exemplo). Se o volume do Postgres já existir de uma versão anterior, rode `docker compose down -v` para recriá-lo. Heartbeats, catálogo, contagem, ranking e SSE já são reais. Do mock só restam `/health` e o simulador, que ainda não alimenta o ranking real.

---

## 8. Roteiro

- [x] Desenho do sistema e decisões
- [x] Estrutura de pastas e API mock com o contrato final
- [x] Redis: `players:{gameId}` e o repository de heartbeats (em lote)
- [x] Catálogo de jogos no Postgres, em cache na memória, validando os sinais
- [x] Heartbeats registram o jogo em `games:active` e o job conta só os ativos (script Lua, lock e `SSCAN`)
- [x] Endpoints de leitura do `ranking:now` (top N e detalhe do jogo), servidos de um snapshot por instância
- [x] Stream SSE com leitura única por instância
- [ ] Postgres: amostras por minuto (pico de 24 h)
- [ ] Interface React (ranking ao vivo, detalhe do jogo, simulador)
- [ ] Teste de carga (k6) e calibragem das metas
- [ ] Falhas induzidas (derrubar Redis e job, reiniciar instâncias)
- [ ] Jogo gigante: fatiar o conjunto ou usar HyperLogLog
