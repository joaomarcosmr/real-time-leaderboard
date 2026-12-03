import { Injectable } from '@nestjs/common';
import { RankingQueryDto } from '../dtos/ranking-query.dto';
import { RankingDto } from '../dtos/ranking.dto';
import { RankingSnapshotService } from './ranking-snapshot.service';

@Injectable()
export class LeaderboardService {
  constructor(private readonly snapshot: RankingSnapshotService) {}

  top(query: RankingQueryDto): RankingDto {
    return this.snapshot.top(query.limit);
  }
}
