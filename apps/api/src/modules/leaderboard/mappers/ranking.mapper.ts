import { GameStandingDto } from '../dtos/game-standing.dto';
import { RankingEntryDto } from '../dtos/ranking-entry.dto';
import { RankingDto } from '../dtos/ranking.dto';
import { GameStanding, RankedGame } from '../entities/ranked-game.entity';

export class RankingMapper {
  static toEntries(games: RankedGame[], names: Map<string, string>): RankingEntryDto[] {
    return games.map((game, index) => ({
      rank: index + 1,
      gameId: game.gameId,
      name: names.get(game.gameId) ?? game.gameId,
      players: game.players,
    }));
  }

  static toRanking(entries: RankingEntryDto[], limit: number): RankingDto {
    return { entries: entries.slice(0, limit) };
  }

  static entryToStanding(entry: RankingEntryDto): GameStandingDto {
    return { gameId: entry.gameId, name: entry.name, players: entry.players, rank: entry.rank };
  }

  static toStanding(gameId: string, name: string, standing: GameStanding): GameStandingDto {
    return { gameId, name, players: standing.players, rank: standing.rank };
  }
}
