import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { GamesService } from '../../games/services/games.service';
import { HeartbeatsAcceptedDto } from '../dtos/heartbeats-accepted.dto';
import { RegisterHeartbeatsDto } from '../dtos/register-heartbeats.dto';
import { Heartbeat } from '../entities/heartbeat.entity';
import { HeartbeatMapper } from '../mappers/heartbeat.mapper';
import { HeartbeatsRepository } from '../repositories/heartbeats.repository';

@Injectable()
export class HeartbeatsService {
  constructor(
    private readonly repository: HeartbeatsRepository,
    private readonly games: GamesService,
  ) {}

  async register(dto: RegisterHeartbeatsDto): Promise<HeartbeatsAcceptedDto> {
    const heartbeats = HeartbeatMapper.toEntities(dto, Date.now());
    const rejectedGameIds = this.games.findUnknownIds(new Set(heartbeats.map((beat) => beat.gameId)));
    const accepted = this.withoutGames(heartbeats, rejectedGameIds);

    if (accepted.length === 0) {
      throw new UnprocessableEntityException({
        message: 'Nenhum jogo do lote existe no catálogo',
        rejectedGameIds,
      });
    }

    await this.repository.touchMany(accepted);
    return HeartbeatMapper.toResult(accepted, rejectedGameIds);
  }

  private withoutGames(heartbeats: Heartbeat[], gameIds: string[]): Heartbeat[] {
    if (gameIds.length === 0) return heartbeats;
    const excluded = new Set(gameIds);
    return heartbeats.filter((beat) => !excluded.has(beat.gameId));
  }
}
