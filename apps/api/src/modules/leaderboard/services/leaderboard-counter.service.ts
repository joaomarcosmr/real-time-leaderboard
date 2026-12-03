import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { CounterConfig } from '../../../config/configuration';
import { LeaderboardRepository } from '../repositories/leaderboard.repository';

export interface CountResult {
  games: number;
  durationMs: number;
}

@Injectable()
export class LeaderboardCounterService {
  private readonly ownerId = randomUUID();

  constructor(
    private readonly repository: LeaderboardRepository,
    private readonly config: ConfigService,
  ) {}

  async tick(): Promise<CountResult | null> {
    const { activeWindowMs, batchSize, lockTtlMs } = this.config.getOrThrow<CounterConfig>('counter');

    const isLeader = await this.repository.acquireOrRenewLock(this.ownerId, lockTtlMs);
    if (!isLeader) return null;

    const startedAt = Date.now();
    const cutoff = startedAt - activeWindowMs;
    let cursor = '0';
    let games = 0;

    do {
      const page = await this.repository.scanActiveGames(cursor, batchSize);
      cursor = page.cursor;

      for (const batch of this.chunk(page.gameIds, batchSize)) {
        await this.repository.countAndCleanup(batch, cutoff);
        games += batch.length;
      }
    } while (cursor !== '0');

    return { games, durationMs: Date.now() - startedAt };
  }

  private chunk<T>(items: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
    return chunks;
  }
}
