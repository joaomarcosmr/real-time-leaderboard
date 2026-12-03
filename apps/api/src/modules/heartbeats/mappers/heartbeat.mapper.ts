import { HeartbeatsAcceptedDto } from '../dtos/heartbeats-accepted.dto';
import { RegisterHeartbeatsDto } from '../dtos/register-heartbeats.dto';
import { Heartbeat } from '../entities/heartbeat.entity';

export class HeartbeatMapper {
  static toEntities(dto: RegisterHeartbeatsDto, at: number): Heartbeat[] {
    return dto.heartbeats.map(({ userId, gameId }) => ({ userId, gameId, at }));
  }

  static toResult(accepted: Heartbeat[], rejectedGameIds: string[]): HeartbeatsAcceptedDto {
    return { accepted: accepted.length, rejectedGameIds };
  }
}
