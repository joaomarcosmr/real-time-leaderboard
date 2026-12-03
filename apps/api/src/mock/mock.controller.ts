import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  MessageEvent,
  NotFoundException,
  Param,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import { interval, map, Observable, startWith } from 'rxjs';
import { MockStore } from './mock.store';

// Contrato que a API real vai respeitar. Tudo aqui é provisório e fictício.
@Controller()
export class MockController {
  constructor(private readonly store: MockStore) {}

  @Get('health')
  health() {
    return { status: 'ok', mode: 'mock' };
  }

  /** Sinal de "estou jogando X". O jogador manda a cada ~30 s. */
  @Post('heartbeats')
  @HttpCode(202)
  heartbeat(@Body() body: { userId?: string; gameId?: string }) {
    if (!body.userId || !body.gameId) {
      throw new BadRequestException('userId e gameId são obrigatórios');
    }
    if (!this.store.hasGame(body.gameId)) {
      throw new NotFoundException(`jogo desconhecido: ${body.gameId}`);
    }
    this.store.heartbeat(body.userId, body.gameId);
    return { status: 'accepted' };
  }

  @Get('games/ranking')
  ranking(@Query('limit') limit = '10') {
    return { entries: this.store.ranking(this.parseLimit(limit)) };
  }

  @Sse('games/ranking/stream')
  stream(@Query('limit') limit = '10'): Observable<MessageEvent> {
    const size = this.parseLimit(limit);
    return interval(1000).pipe(
      startWith(0),
      map(() => ({ data: { entries: this.store.ranking(size) } })),
    );
  }

  @Get('games/:gameId')
  game(@Param('gameId') gameId: string) {
    const detail = this.store.detail(gameId);
    if (!detail) throw new NotFoundException(`jogo desconhecido: ${gameId}`);
    return detail;
  }

  /** Simula jogadores entrando num jogo (só para testes). */
  @Post('simulator/burst')
  @HttpCode(202)
  burst(@Body() body: { gameId?: string; count?: number }) {
    const gameId = body.gameId ?? 'cs2';
    if (!this.store.hasGame(gameId)) {
      throw new NotFoundException(`jogo desconhecido: ${gameId}`);
    }
    const count = Math.min(Math.max(Number(body.count) || 100, 1), 100_000);
    for (let i = 0; i < count; i++) this.store.heartbeat(`sim-${gameId}-${i}`, gameId);
    return { simulated: count, gameId };
  }

  private parseLimit(limit: string): number {
    return Math.min(Math.max(Number(limit) || 10, 1), 100);
  }
}
