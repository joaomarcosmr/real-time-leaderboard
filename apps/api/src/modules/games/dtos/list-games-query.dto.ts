import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export const DEFAULT_GAMES_PAGE_SIZE = 20;
export const MAX_GAMES_PAGE_SIZE = 100;

export class ListGamesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_GAMES_PAGE_SIZE)
  limit: number = DEFAULT_GAMES_PAGE_SIZE;

  @IsOptional()
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  after?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
