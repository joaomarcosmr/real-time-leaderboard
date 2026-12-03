export interface RankedGame {
  gameId: string;
  players: number;
}

export interface GameStanding {
  players: number;
  rank: number | null;
}
