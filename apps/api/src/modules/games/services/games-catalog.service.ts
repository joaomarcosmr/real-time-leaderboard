import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CatalogConfig } from '../../../config/configuration';
import { GameCursor, GamesRepository } from '../repositories/games.repository';

const PAGE_SIZE = 5000;
const SAFETY_MARGIN_SECONDS = 5;

@Injectable()
export class GamesCatalogService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GamesCatalogService.name);
  private readonly gameIds = new Set<string>();
  private cursor: GameCursor | null = null;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly repository: GamesRepository,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.refresh();
    const { refreshMs } = this.config.getOrThrow<CatalogConfig>('catalog');
    this.timer = setInterval(() => void this.refreshSafely(), refreshMs);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  add(gameId: string): void {
    this.gameIds.add(gameId);
  }

  findUnknown(gameIds: Iterable<string>): string[] {
    const unknown: string[] = [];
    for (const gameId of gameIds) {
      if (!this.gameIds.has(gameId)) unknown.push(gameId);
    }
    return unknown;
  }

  private async refresh(): Promise<void> {
    const sizeBefore = this.gameIds.size;
    let after = this.cursor;
    let margin = after ? SAFETY_MARGIN_SECONDS : 0;

    for (;;) {
      const page = await this.repository.findIdsPage(after, PAGE_SIZE, margin);
      for (const { gameId } of page) this.gameIds.add(gameId);

      if (page.length > 0) {
        const last = page[page.length - 1];
        after = { updatedAt: last.updatedAt, gameId: last.gameId };
        this.cursor = after;
      }
      margin = 0;

      if (page.length < PAGE_SIZE) break;
    }

    const added = this.gameIds.size - sizeBefore;
    if (added > 0) this.logger.log(`Catálogo: +${added} jogos (total ${this.gameIds.size})`);
  }

  private async refreshSafely(): Promise<void> {
    try {
      await this.refresh();
    } catch (error) {
      this.logger.error(`Falha ao atualizar o catálogo, mantendo a versão anterior: ${(error as Error).message}`);
    }
  }
}
