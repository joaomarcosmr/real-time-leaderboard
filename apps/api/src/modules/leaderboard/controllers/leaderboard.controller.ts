import { Controller, Get, Query } from '@nestjs/common';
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
}
