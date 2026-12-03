import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { ACTIVE_GAMES_KEY, COUNTER_LOCK_KEY, playersKey, RANKING_KEY } from '../../../infra/redis/redis-keys';
import { REDIS_CLIENT } from '../../../infra/redis/redis.constants';
import { RankedGame } from '../entities/ranked-game.entity';

const COUNT_AND_CLEANUP = `
local cutoff = ARGV[1]
for i = 3, #KEYS do
  local gameId = ARGV[i - 1]
  redis.call('ZREMRANGEBYSCORE', KEYS[i], '-inf', cutoff)
  local count = redis.call('ZCARD', KEYS[i])
  if count > 0 then
    redis.call('ZADD', KEYS[1], count, gameId)
  else
    redis.call('ZREM', KEYS[1], gameId)
    redis.call('SREM', KEYS[2], gameId)
  end
end
return #KEYS - 2
`;

const ACQUIRE_OR_RENEW_LOCK = `
local owner = redis.call('GET', KEYS[1])
if owner == ARGV[1] then
  redis.call('PEXPIRE', KEYS[1], ARGV[2])
  return 1
end
if not owner then
  redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
  return 1
end
return 0
`;

export interface ActiveGamesPage {
  cursor: string;
  gameIds: string[];
}

@Injectable()
export class LeaderboardRepository {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async topGames(limit: number): Promise<RankedGame[]> {
    const raw = await this.redis.zrevrange(RANKING_KEY, 0, limit - 1, 'WITHSCORES');
    const games: RankedGame[] = [];
    for (let i = 0; i < raw.length; i += 2) {
      games.push({ gameId: raw[i], players: Number(raw[i + 1]) });
    }
    return games;
  }

  async scanActiveGames(cursor: string, count: number): Promise<ActiveGamesPage> {
    const [next, gameIds] = await this.redis.sscan(ACTIVE_GAMES_KEY, cursor, 'COUNT', count);
    return { cursor: next, gameIds };
  }

  async countAndCleanup(gameIds: string[], cutoff: number): Promise<void> {
    const keys = [RANKING_KEY, ACTIVE_GAMES_KEY, ...gameIds.map(playersKey)];
    await this.redis.eval(COUNT_AND_CLEANUP, keys.length, ...keys, cutoff, ...gameIds);
  }

  async acquireOrRenewLock(owner: string, ttlMs: number): Promise<boolean> {
    const result = await this.redis.eval(ACQUIRE_OR_RENEW_LOCK, 1, COUNTER_LOCK_KEY, owner, ttlMs);
    return result === 1;
  }
}
