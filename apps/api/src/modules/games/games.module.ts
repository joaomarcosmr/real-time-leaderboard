import { Module } from '@nestjs/common';
import { GamesController } from './controllers/games.controller';
import { GamesRepository } from './repositories/games.repository';
import { GamesCatalogService } from './services/games-catalog.service';
import { GamesService } from './services/games.service';

@Module({
  controllers: [GamesController],
  providers: [GamesService, GamesCatalogService, GamesRepository],
  exports: [GamesService],
})
export class GamesModule {}
