import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configuration } from './config/configuration';
import { DatabaseModule } from './infra/database/database.module';
import { RedisModule } from './infra/redis/redis.module';
import { GamesModule } from './modules/games/games.module';
import { HeartbeatsModule } from './modules/heartbeats/heartbeats.module';
import { LeaderboardModule } from './modules/leaderboard/leaderboard.module';
import { MockModule } from './mock/mock.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    DatabaseModule,
    RedisModule,
    GamesModule,
    HeartbeatsModule,
    LeaderboardModule,
    MockModule,
  ],
})
export class AppModule {}
