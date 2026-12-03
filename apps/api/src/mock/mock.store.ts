import { Injectable } from '@nestjs/common';

export const PERIODS = ['weekly', 'monthly', 'all-time'] as const;
export type Period = (typeof PERIODS)[number];

export interface Entry {
  rank: number;
  userId: string;
  score: number;
}

const SEED_USERS = [
  'ana', 'bruno', 'carla', 'diego', 'elisa', 'fabio', 'gabi', 'hugo', 'iris', 'joao',
  'karen', 'lucas', 'marina', 'nuno', 'olga', 'paulo', 'quenia', 'rafa', 'sofia', 'tiago',
];

/** Estado em memória que imita o ranking. Some ao reiniciar. */
@Injectable()
export class MockStore {
  private readonly boards = new Map<string, Map<string, number>>();

  add(scopes: string[], userId: string, points: number): void {
    for (const scope of scopes) {
      for (const period of PERIODS) {
        const board = this.board(scope, period);
        board.set(userId, (board.get(userId) ?? 0) + points);
      }
    }
  }

  top(scope: string, period: Period, limit: number): Entry[] {
    return [...this.board(scope, period).entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([userId, score], index) => ({ rank: index + 1, userId, score }));
  }

  standing(scope: string, period: Period, userId: string): { rank: number | null; score: number } {
    const all = this.top(scope, period, Number.MAX_SAFE_INTEGER);
    const found = all.find((entry) => entry.userId === userId);
    return { rank: found?.rank ?? null, score: found?.score ?? 0 };
  }

  private board(scope: string, period: Period): Map<string, number> {
    const key = `${scope}:${period}`;
    let board = this.boards.get(key);
    if (!board) {
      board = new Map(SEED_USERS.map((user) => [user, 100 + Math.floor(Math.random() * 900)]));
      this.boards.set(key, board);
    }
    return board;
  }
}
