import { Controller, Get, MessageEvent, Param, Query, Sse } from '@nestjs/common';
import { map, Observable } from 'rxjs';
import { GameParamDto } from '../dtos/game-param.dto';
import { GameStandingDto } from '../dtos/game-standing.dto';
import { RankingQueryDto } from '../dtos/ranking-query.dto';
import { RankingDto } from '../dtos/ranking.dto';
import { LeaderboardService } from '../services/leaderboard.service';

@Controller('games')
export class LeaderboardController {
  constructor(private readonly service: LeaderboardService) {}

  @Get('ranking')
  top(@Query() query: RankingQueryDto): RankingDto {
    return this.service.top(query);
  }

  @Sse('ranking/stream')
  stream(@Query() query: RankingQueryDto): Observable<MessageEvent> {
    return this.service.stream(query).pipe(map((ranking) => ({ data: ranking })));
  }

  @Get(':gameId')
  game(@Param() params: GameParamDto): Promise<GameStandingDto> {
    return this.service.game(params.gameId);
  }
}
