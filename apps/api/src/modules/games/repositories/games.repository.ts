import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../../../infra/database/database.constants';
import { GameIdChange } from '../entities/game-id-change.entity';
import { GameIdRow } from '../entities/game-id.row';
import { Game } from '../entities/game.entity';
import { GameRow } from '../entities/game.row';
import { GameMapper } from '../mappers/game.mapper';

export interface GameCursor {
  updatedAt: string;
  gameId: string;
}

export interface GamesPageQuery {
  limit: number;
  after?: string;
  search?: string;
}

@Injectable()
export class GamesRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async findPage({ limit, after, search }: GamesPageQuery): Promise<Game[]> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (after) {
      values.push(after);
      conditions.push(`game_id > $${values.length}`);
    }
    if (search) {
      values.push(`${this.escapeLike(search.toLowerCase())}%`);
      conditions.push(`lower(name) LIKE $${values.length}`);
    }
    values.push(limit);

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await this.pool.query<GameRow>(
      `SELECT game_id, name FROM games ${where} ORDER BY game_id LIMIT $${values.length}`,
      values,
    );
    return rows.map(GameMapper.fromRow);
  }

  async findByIds(gameIds: string[]): Promise<Game[]> {
    const { rows } = await this.pool.query<GameRow>(
      'SELECT game_id, name FROM games WHERE game_id = ANY($1::text[])',
      [gameIds],
    );
    return rows.map(GameMapper.fromRow);
  }

  async findIdsPage(after: GameCursor | null, limit: number, marginSeconds = 0): Promise<GameIdChange[]> {
    const { rows } = after
      ? await this.pool.query<GameIdRow>(
          `SELECT game_id, updated_at::text AS updated_at
             FROM games
            WHERE (updated_at, game_id) > ($1::timestamptz - make_interval(secs => $3::double precision), $2::text)
            ORDER BY updated_at, game_id
            LIMIT $4`,
          [after.updatedAt, after.gameId, marginSeconds, limit],
        )
      : await this.pool.query<GameIdRow>(
          'SELECT game_id, updated_at::text AS updated_at FROM games ORDER BY updated_at, game_id LIMIT $1',
          [limit],
        );
    return rows.map(GameMapper.toIdChange);
  }

  async insertIfAbsent(game: Game): Promise<boolean> {
    const row = GameMapper.toRow(game);
    const result = await this.pool.query(
      'INSERT INTO games (game_id, name) VALUES ($1, $2) ON CONFLICT (game_id) DO NOTHING',
      [row.game_id, row.name],
    );
    return result.rowCount === 1;
  }

  private escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, (char) => `\\${char}`);
  }
}
