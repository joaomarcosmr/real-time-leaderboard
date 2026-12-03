import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CreateGameDto } from '../dtos/create-game.dto';
import { GameDto } from '../dtos/game.dto';
import { GamesPageDto } from '../dtos/games-page.dto';
import { ListGamesQueryDto } from '../dtos/list-games-query.dto';
import { GamesService } from '../services/games.service';

@Controller('games')
export class GamesController {
  constructor(private readonly service: GamesService) {}

  @Get()
  list(@Query() query: ListGamesQueryDto): Promise<GamesPageDto> {
    return this.service.list(query);
  }

  @Post()
  create(@Body() dto: CreateGameDto): Promise<GameDto> {
    return this.service.create(dto);
  }
}
