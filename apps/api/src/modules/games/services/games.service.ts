import { ConflictException, Injectable } from '@nestjs/common';
import { CreateGameDto } from '../dtos/create-game.dto';
import { GameDto } from '../dtos/game.dto';
import { GamesPageDto } from '../dtos/games-page.dto';
import { ListGamesQueryDto } from '../dtos/list-games-query.dto';
import { GameMapper } from '../mappers/game.mapper';
import { GamesRepository } from '../repositories/games.repository';
import { GamesCatalogService } from './games-catalog.service';

@Injectable()
export class GamesService {
  private readonly names = new Map<string, string>();

  constructor(
    private readonly repository: GamesRepository,
    private readonly catalog: GamesCatalogService,
  ) {}

  async list(query: ListGamesQueryDto): Promise<GamesPageDto> {
    const games = await this.repository.findPage({
      limit: query.limit + 1,
      after: query.after,
      search: query.search,
    });
    return GameMapper.toPage(games, query.limit);
  }

  async create(dto: CreateGameDto): Promise<GameDto> {
    const game = GameMapper.fromCreateDto(dto);
    const created = await this.repository.insertIfAbsent(game);
    if (!created) throw new ConflictException(`Jogo já existe: ${game.gameId}`);
    this.catalog.add(game.gameId);
    return GameMapper.toDto(game);
  }

  findUnknownIds(gameIds: Iterable<string>): string[] {
    return this.catalog.findUnknown(gameIds);
  }

  async namesOf(gameIds: string[]): Promise<Map<string, string>> {
    const missing = gameIds.filter((gameId) => !this.names.has(gameId));
    if (missing.length > 0) {
      const games = await this.repository.findByIds(missing);
      for (const game of games) this.names.set(game.gameId, game.name);
    }

    const found = new Map<string, string>();
    for (const gameId of gameIds) {
      const name = this.names.get(gameId);
      if (name !== undefined) found.set(gameId, name);
    }
    return found;
  }
}
