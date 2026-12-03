import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { HeartbeatsAcceptedDto } from '../dtos/heartbeats-accepted.dto';
import { RegisterHeartbeatsDto } from '../dtos/register-heartbeats.dto';
import { HeartbeatsService } from '../services/heartbeats.service';

@Controller('heartbeats')
export class HeartbeatsController {
  constructor(private readonly service: HeartbeatsService) {}

  @Post()
  @HttpCode(202)
  register(@Body() dto: RegisterHeartbeatsDto): Promise<HeartbeatsAcceptedDto> {
    return this.service.register(dto);
  }
}
