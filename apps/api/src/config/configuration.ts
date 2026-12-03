export interface RedisConfig {
  host: string;
  port: number;
}

export interface DatabaseConfig {
  url: string;
}

export interface CatalogConfig {
  refreshMs: number;
}

export interface CounterConfig {
  intervalMs: number;
  activeWindowMs: number;
  batchSize: number;
  lockTtlMs: number;
}

export interface StreamConfig {
  intervalMs: number;
}

export interface AppConfig {
  port: number;
  redis: RedisConfig;
  database: DatabaseConfig;
  catalog: CatalogConfig;
  counter: CounterConfig;
  stream: StreamConfig;
}

export const configuration = (): AppConfig => ({
  port: Number(process.env.PORT ?? 3100),
  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: Number(process.env.REDIS_PORT ?? 6390),
  },
  database: {
    url: process.env.DATABASE_URL ?? 'postgres://leaderboard:leaderboard@localhost:5460/leaderboard',
  },
  catalog: {
    refreshMs: Number(process.env.CATALOG_REFRESH_MS ?? 30_000),
  },
  counter: {
    intervalMs: Number(process.env.COUNT_INTERVAL_MS ?? 1000),
    activeWindowMs: Number(process.env.ACTIVE_WINDOW_MS ?? 60_000),
    batchSize: Number(process.env.COUNT_BATCH_SIZE ?? 1000),
    lockTtlMs: Number(process.env.COUNT_LOCK_TTL_MS ?? 3000),
  },
  stream: {
    intervalMs: Number(process.env.STREAM_INTERVAL_MS ?? 1000),
  },
});
