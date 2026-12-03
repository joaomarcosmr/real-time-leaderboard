import { Body, Controller, Get, HttpCode, NotFoundException, Post } from '@nestjs/common';
import { MockStore } from './mock.store';

@Controller()
export class MockController {
  constructor(private readonly store: MockStore) {}

  @Get('health')
  health() {
    return { status: 'ok', mode: 'mock' };
  }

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
}
