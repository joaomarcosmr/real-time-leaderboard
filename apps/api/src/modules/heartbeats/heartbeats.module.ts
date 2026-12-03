import { Module } from '@nestjs/common';
import { GamesModule } from '../games/games.module';
import { HeartbeatsController } from './controllers/heartbeats.controller';
import { HeartbeatsRepository } from './repositories/heartbeats.repository';
import { HeartbeatsService } from './services/heartbeats.service';

@Module({
  imports: [GamesModule],
  controllers: [HeartbeatsController],
  providers: [HeartbeatsService, HeartbeatsRepository],
})
export class HeartbeatsModule {}
