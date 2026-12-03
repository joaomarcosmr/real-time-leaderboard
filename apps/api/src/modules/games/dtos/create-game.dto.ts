import { IsString, Length, Matches } from 'class-validator';

export class CreateGameDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  gameId!: string;

  @IsString()
  @Length(1, 100)
  name!: string;
}
