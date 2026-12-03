import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CounterConfig } from '../../../config/configuration';
import { LeaderboardCounterService } from '../services/leaderboard-counter.service';

@Injectable()
export class CountActiveJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CountActiveJob.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  private leader = false;

  constructor(
    private readonly service: LeaderboardCounterService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    const { intervalMs } = this.config.getOrThrow<CounterConfig>('counter');
    this.timer = setInterval(() => void this.run(intervalMs), intervalMs);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private async run(intervalMs: number): Promise<void> {
    if (this.running) return;
    this.running = true;

    try {
      const result = await this.service.tick();
      this.trackLeadership(result !== null);
      if (result && result.durationMs > intervalMs) {
        this.logger.warn(`Contagem lenta: ${result.games} jogos em ${result.durationMs} ms`);
      }
    } catch (error) {
      this.logger.error(`Falha na contagem: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private trackLeadership(isLeader: boolean): void {
    if (isLeader === this.leader) return;
    this.leader = isLeader;
    this.logger.log(isLeader ? 'Assumiu a contagem' : 'Deixou a contagem');
  }
}
