import { Module } from '@nestjs/common';
import { CountActiveJob } from './jobs/count-active.job';
import { LeaderboardRepository } from './repositories/leaderboard.repository';
import { LeaderboardCounterService } from './services/leaderboard-counter.service';

@Module({
  providers: [LeaderboardRepository, LeaderboardCounterService, CountActiveJob],
})
export class LeaderboardModule {}
