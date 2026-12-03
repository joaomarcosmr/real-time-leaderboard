import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { defer, map, Observable, startWith, Subject } from 'rxjs';
import { StreamConfig } from '../../../config/configuration';
import { GamesService } from '../../games/services/games.service';
import { RankingEntryDto } from '../dtos/ranking-entry.dto';
import { RankingDto } from '../dtos/ranking.dto';
import { RankingMapper } from '../mappers/ranking.mapper';
import { LeaderboardRepository } from '../repositories/leaderboard.repository';
import { MAX_RANKING_SIZE } from '../dtos/ranking-query.dto';

@Injectable()
export class RankingSnapshotService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RankingSnapshotService.name);
  private readonly updates = new Subject<RankingEntryDto[]>();
  private entries: RankingEntryDto[] = [];
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly repository: LeaderboardRepository,
    private readonly games: GamesService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.refreshSafely();
    const { intervalMs } = this.config.getOrThrow<StreamConfig>('stream');
    this.timer = setInterval(() => void this.refreshSafely(), intervalMs);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
    this.updates.complete();
  }

  top(limit: number): RankingDto {
    return RankingMapper.toRanking(this.entries, limit);
  }

  watch(limit: number): Observable<RankingDto> {
    return defer(() =>
      this.updates.pipe(
        startWith(this.entries),
        map((entries) => RankingMapper.toRanking(entries, limit)),
      ),
    );
  }

  find(gameId: string): RankingEntryDto | undefined {
    return this.entries.find((entry) => entry.gameId === gameId);
  }

  private async refreshSafely(): Promise<void> {
    try {
      const games = await this.repository.topGames(MAX_RANKING_SIZE);
      const names = await this.games.namesOf(games.map((game) => game.gameId));
      this.entries = RankingMapper.toEntries(games, names);
      this.updates.next(this.entries);
    } catch (error) {
      this.logger.error(`Falha ao atualizar o ranking, mantendo o anterior: ${(error as Error).message}`);
    }
  }
}
