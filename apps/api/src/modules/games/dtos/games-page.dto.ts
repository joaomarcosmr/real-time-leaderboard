import { GameDto } from './game.dto';

export class GamesPageDto {
  items!: GameDto[];
  nextCursor!: string | null;
}
