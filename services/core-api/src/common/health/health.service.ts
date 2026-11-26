/**
 * Readiness checks
 *
 * `GET /health/ready` answers "can this instance serve traffic": PostgreSQL always has to
 * answer, Redis has to answer when REDIS_URL is configured (without it the app runs as a single
 * instance on in-memory fallbacks, reported as `not_configured`). Liveness (`GET /health`) stays
 * static and never touches a dependency.
 *
 * @module Common/Health
 */

import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { isRedisConfigured } from '../redis/redis-config';

export type DependencyStatus = 'ok' | 'down' | 'not_configured';

export interface ReadinessReport {
  status: 'ready' | 'not_ready';
  checks: { postgres: DependencyStatus; redis: DependencyStatus };
}

/** How long one dependency may take before it counts as down (probes usually time out at 1 to 5 s). */
export const READINESS_CHECK_TIMEOUT_MS = 1500;

/** Rejects when `work` takes longer than `timeoutMs`; the timer never keeps the process alive. */
async function withTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`timed out after ${timeoutMs} ms`)), timeoutMs);
        timer.unref();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService
  ) {}

  async checkReadiness(): Promise<ReadinessReport> {
    const [postgres, redis] = await Promise.all([this.checkPostgres(), this.checkRedis()]);
    const ready = postgres === 'ok' && redis !== 'down';
    return { status: ready ? 'ready' : 'not_ready', checks: { postgres, redis } };
  }

  private async checkPostgres(): Promise<DependencyStatus> {
    try {
      // Bounded in the database too (statement_timeout, local to this transaction): a hung query
      // is cancelled server-side and gives its pool connection back, not just abandoned by the
      // JS timer.
      await withTimeout(
        Promise.resolve(
          this.prisma.$transaction(
            async (tx) => {
              await tx.$queryRaw`SELECT set_config('statement_timeout', ${String(READINESS_CHECK_TIMEOUT_MS)}, true)`;
              await tx.$queryRaw`SELECT 1`;
            },
            { maxWait: READINESS_CHECK_TIMEOUT_MS, timeout: READINESS_CHECK_TIMEOUT_MS * 2 }
          )
        ),
        READINESS_CHECK_TIMEOUT_MS
      );
      return 'ok';
    } catch (error) {
      this.logger.warn(`Readiness: postgres check failed: ${(error as Error)?.message}`);
      return 'down';
    }
  }

  private async checkRedis(): Promise<DependencyStatus> {
    if (!isRedisConfigured(process.env)) return 'not_configured';
    try {
      if (!this.redis.isConnected()) throw new Error('not connected');
      await withTimeout(this.redis.getClient().ping(), READINESS_CHECK_TIMEOUT_MS);
      return 'ok';
    } catch (error) {
      this.logger.warn(`Readiness: redis check failed: ${(error as Error)?.message}`);
      return 'down';
    }
  }
}
