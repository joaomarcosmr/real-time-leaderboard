import { Module } from '@nestjs/common';
import { GamesModule } from '../games/games.module';
import { LeaderboardController } from './controllers/leaderboard.controller';
import { CountActiveJob } from './jobs/count-active.job';
import { LeaderboardRepository } from './repositories/leaderboard.repository';
import { LeaderboardCounterService } from './services/leaderboard-counter.service';
import { LeaderboardService } from './services/leaderboard.service';
import { RankingSnapshotService } from './services/ranking-snapshot.service';

@Module({
  imports: [GamesModule],
  controllers: [LeaderboardController],
  providers: [
    LeaderboardRepository,
    LeaderboardCounterService,
    LeaderboardService,
    RankingSnapshotService,
    CountActiveJob,
  ],
})
export class LeaderboardModule {}
