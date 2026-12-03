import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const DEFAULT_RANKING_SIZE = 10;
export const MAX_RANKING_SIZE = 100;

export class RankingQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_RANKING_SIZE)
  limit: number = DEFAULT_RANKING_SIZE;
}
