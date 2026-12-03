import { Matches } from 'class-validator';

export class GameParamDto {
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  gameId!: string;
}
