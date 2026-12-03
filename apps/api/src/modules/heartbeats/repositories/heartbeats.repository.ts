import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../../../infra/redis/redis.constants';
import { Heartbeat } from '../entities/heartbeat.entity';

@Injectable()
export class HeartbeatsRepository {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async touchMany(heartbeats: Heartbeat[]): Promise<void> {
    const pipeline = this.redis.pipeline();

    for (const [gameId, scoreMembers] of this.groupByGame(heartbeats)) {
      pipeline.zadd(this.playersKey(gameId), ...scoreMembers);
    }

    const results = await pipeline.exec();
    const failure = results?.find(([error]) => error)?.[0];
    if (failure) throw failure;
  }

  private groupByGame(heartbeats: Heartbeat[]): Map<string, Array<string | number>> {
    const groups = new Map<string, Array<string | number>>();
    for (const { gameId, userId, at } of heartbeats) {
      const scoreMembers = groups.get(gameId) ?? [];
      scoreMembers.push(at, userId);
      groups.set(gameId, scoreMembers);
    }
    return groups;
  }

  private playersKey(gameId: string): string {
    return `players:${gameId}`;
  }
}
