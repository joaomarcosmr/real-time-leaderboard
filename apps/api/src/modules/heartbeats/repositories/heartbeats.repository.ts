import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { ACTIVE_GAMES_KEY, playersKey } from '../../../infra/redis/redis-keys';
import { REDIS_CLIENT } from '../../../infra/redis/redis.constants';
import { Heartbeat } from '../entities/heartbeat.entity';

@Injectable()
export class HeartbeatsRepository {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async touchMany(heartbeats: Heartbeat[]): Promise<void> {
    const pipeline = this.redis.pipeline();
    const groups = this.groupByGame(heartbeats);

    for (const [gameId, scoreMembers] of groups) {
      pipeline.zadd(playersKey(gameId), ...scoreMembers);
    }
    pipeline.sadd(ACTIVE_GAMES_KEY, ...groups.keys());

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
}
