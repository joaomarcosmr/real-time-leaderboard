import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { HeartbeatDto } from './heartbeat.dto';

export const MAX_HEARTBEATS_PER_REQUEST = 1000;

export class RegisterHeartbeatsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_HEARTBEATS_PER_REQUEST)
  @ValidateNested({ each: true })
  @Type(() => HeartbeatDto)
  heartbeats!: HeartbeatDto[];
}
