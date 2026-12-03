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

export interface AppConfig {
  port: number;
  redis: RedisConfig;
  database: DatabaseConfig;
  catalog: CatalogConfig;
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
});
