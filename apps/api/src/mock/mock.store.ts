import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

/** Janela de atividade: quem não manda sinal há mais que isso deixa de contar. */
const ACTIVE_WINDOW_MS = 60_000;

export interface RankingEntry {
  rank: number;
  gameId: string;
  name: string;
  players: number;
}

export interface GameDetail extends RankingEntry {
  peak24h: number;
}

interface Game {
  gameId: string;
  name: string;
  base: number; // jogadores "de fundo" que oscilam sozinhos (nomes e números fictícios)
  peak: number;
}

const SEED: Array<Pick<Game, 'gameId' | 'name' | 'base'>> = [
  { gameId: 'cs2', name: 'Counter-Strike 2', base: 1_000_000 },
  { gameId: 'rust', name: 'Rust', base: 500_000 },
  { gameId: 'dota2', name: 'Dota 2', base: 420_000 },
  { gameId: 'pubg', name: 'PUBG: Battlegrounds', base: 310_000 },
  { gameId: 'apex', name: 'Apex Legends', base: 190_000 },
  { gameId: 'gta5', name: 'Grand Theft Auto V', base: 140_000 },
  { gameId: 'bg3', name: "Baldur's Gate 3", base: 95_000 },
  { gameId: 'tf2', name: 'Team Fortress 2', base: 60_000 },
  { gameId: 'elden', name: 'Elden Ring', base: 45_000 },
  { gameId: 'pal', name: 'Palworld', base: 30_000 },
];

/**
 * Imita o comportamento do sistema real: o sinal de um jogador só aparece na
 * contagem no próximo "tick" de 1 s, e quem para de mandar sinal expira.
 */
@Injectable()
export class MockStore implements OnModuleInit, OnModuleDestroy {
  private readonly games = new Map<string, Game>();
  private readonly beats = new Map<string, { gameId: string; at: number }>();
  private counted = new Map<string, number>();
  private timer?: NodeJS.Timeout;

  onModuleInit(): void {
    SEED.forEach((game) => this.games.set(game.gameId, { ...game, peak: game.base }));
    this.tick();
    this.timer = setInterval(() => this.tick(), 1000);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  hasGame(gameId: string): boolean {
    return this.games.has(gameId);
  }

  heartbeat(userId: string, gameId: string): void {
    this.beats.set(userId, { gameId, at: Date.now() });
  }

  ranking(limit: number): RankingEntry[] {
    return [...this.games.values()]
      .map((game) => ({ gameId: game.gameId, name: game.name, players: this.players(game) }))
      .sort((a, b) => b.players - a.players)
      .slice(0, limit)
      .map((entry, index) => ({ rank: index + 1, ...entry }));
  }

  detail(gameId: string): GameDetail | null {
    const entry = this.ranking(this.games.size).find((item) => item.gameId === gameId);
    const game = this.games.get(gameId);
    return entry && game ? { ...entry, peak24h: game.peak } : null;
  }

  private players(game: Game): number {
    return game.base + (this.counted.get(game.gameId) ?? 0);
  }

  private tick(): void {
    const limit = Date.now() - ACTIVE_WINDOW_MS;
    const counts = new Map<string, number>();
    for (const [userId, beat] of this.beats) {
      if (beat.at < limit) this.beats.delete(userId);
      else counts.set(beat.gameId, (counts.get(beat.gameId) ?? 0) + 1);
    }
    this.counted = counts;
    for (const game of this.games.values()) {
      game.base = Math.max(0, Math.round(game.base * (1 + (Math.random() - 0.5) * 0.02)));
      game.peak = Math.max(game.peak, this.players(game));
    }
  }
}
