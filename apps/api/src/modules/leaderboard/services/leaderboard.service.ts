import { Injectable, NotFoundException } from '@nestjs/common';
import { Observable } from 'rxjs';
import { GamesService } from '../../games/services/games.service';
import { GameStandingDto } from '../dtos/game-standing.dto';
import { RankingQueryDto } from '../dtos/ranking-query.dto';
import { RankingDto } from '../dtos/ranking.dto';
import { RankingMapper } from '../mappers/ranking.mapper';
import { LeaderboardRepository } from '../repositories/leaderboard.repository';
import { RankingSnapshotService } from './ranking-snapshot.service';

@Injectable()
export class LeaderboardService {
  constructor(
    private readonly snapshot: RankingSnapshotService,
    private readonly repository: LeaderboardRepository,
    private readonly games: GamesService,
  ) {}

  top(query: RankingQueryDto): RankingDto {
    return this.snapshot.top(query.limit);
  }

  stream(query: RankingQueryDto): Observable<RankingDto> {
    return this.snapshot.watch(query.limit);
  }

  async game(gameId: string): Promise<GameStandingDto> {
    if (this.games.findUnknownIds([gameId]).length > 0) {
      throw new NotFoundException(`Jogo desconhecido: ${gameId}`);
    }

    const ranked = this.snapshot.find(gameId);
    if (ranked) return RankingMapper.entryToStanding(ranked);

    const [standing, names] = await Promise.all([this.repository.standing(gameId), this.games.namesOf([gameId])]);
    return RankingMapper.toStanding(gameId, names.get(gameId) ?? gameId, standing);
  }
}
