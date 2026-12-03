import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  MessageEvent,
  Param,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import { interval, map, Observable, startWith } from 'rxjs';
import { MockStore, Period, PERIODS } from './mock.store';

// Contrato que a API real vai respeitar. Tudo aqui é provisório.
@Controller()
export class MockController {
  constructor(private readonly store: MockStore) {}

  @Get('health')
  health() {
    return { status: 'ok', mode: 'mock' };
  }

  @Post('score-events')
  @HttpCode(202)
  createScoreEvent(
    @Body() body: { eventId?: string; userId?: string; points?: number; communityIds?: string[] },
  ) {
    if (!body.eventId || !body.userId || !Number.isInteger(body.points)) {
      throw new BadRequestException('eventId, userId e points (inteiro) são obrigatórios');
    }
    const scopes = ['global', ...(body.communityIds ?? []).map((id) => `community:${id}`)];
    this.store.add(scopes, body.userId, body.points as number);
    return { eventId: body.eventId, status: 'queued' };
  }

  @Get('leaderboards/:scope/:period/top')
  top(@Param('scope') scope: string, @Param('period') period: string, @Query('limit') limit = '10') {
    const parsed = this.parsePeriod(period);
    const size = Math.min(Math.max(Number(limit) || 10, 1), 100);
    return { scope, period: parsed, entries: this.store.top(scope, parsed, size) };
  }

  @Get('leaderboards/:scope/:period/users/:userId')
  userRank(@Param('scope') scope: string, @Param('period') period: string, @Param('userId') userId: string) {
    const parsed = this.parsePeriod(period);
    return { scope, period: parsed, userId, ...this.store.standing(scope, parsed, userId) };
  }

  @Sse('leaderboards/:scope/:period/stream')
  stream(@Param('scope') scope: string, @Param('period') period: string): Observable<MessageEvent> {
    const parsed = this.parsePeriod(period);
    return interval(1000).pipe(
      startWith(0),
      map(() => ({ data: { scope, period: parsed, entries: this.store.top(scope, parsed, 10) } })),
    );
  }

  @Post('simulator/burst')
  @HttpCode(202)
  burst(@Body() body: { count?: number; communities?: number }) {
    const count = Math.min(Math.max(Number(body.count) || 100, 1), 10000);
    const communities = Math.min(Math.max(Number(body.communities) || 3, 0), 20);
    for (let i = 0; i < count; i++) {
      const userId = `u${Math.floor(Math.random() * 50)}`;
      const community = communities ? [`c${1 + Math.floor(Math.random() * communities)}`] : [];
      this.store.add(['global', ...community.map((id) => `community:${id}`)], userId, 1 + Math.floor(Math.random() * 100));
    }
    return { enqueued: count };
  }

  private parsePeriod(period: string): Period {
    if (!(PERIODS as readonly string[]).includes(period)) {
      throw new BadRequestException(`period deve ser um de: ${PERIODS.join(', ')}`);
    }
    return period as Period;
  }
}
