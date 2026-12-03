import { CreateGameDto } from '../dtos/create-game.dto';
import { GameDto } from '../dtos/game.dto';
import { GamesPageDto } from '../dtos/games-page.dto';
import { GameIdChange } from '../entities/game-id-change.entity';
import { GameIdRow } from '../entities/game-id.row';
import { Game } from '../entities/game.entity';
import { GameRow } from '../entities/game.row';

export class GameMapper {
  static fromCreateDto(dto: CreateGameDto): Game {
    return { gameId: dto.gameId, name: dto.name };
  }

  static fromRow(row: GameRow): Game {
    return { gameId: row.game_id, name: row.name };
  }

  static toRow(game: Game): GameRow {
    return { game_id: game.gameId, name: game.name };
  }

  static toIdChange(row: GameIdRow): GameIdChange {
    return { gameId: row.game_id, updatedAt: row.updated_at };
  }

  static toDto(game: Game): GameDto {
    return { gameId: game.gameId, name: game.name };
  }

  static toPage(games: Game[], limit: number): GamesPageDto {
    const hasMore = games.length > limit;
    const items = (hasMore ? games.slice(0, limit) : games).map(GameMapper.toDto);
    return { items, nextCursor: hasMore ? items[items.length - 1].gameId : null };
  }
}
