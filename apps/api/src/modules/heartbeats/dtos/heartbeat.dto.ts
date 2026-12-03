import { IsString, Matches } from 'class-validator';

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export class HeartbeatDto {
  @IsString()
  @Matches(ID_PATTERN)
  userId!: string;

  @IsString()
  @Matches(ID_PATTERN)
  gameId!: string;
}
