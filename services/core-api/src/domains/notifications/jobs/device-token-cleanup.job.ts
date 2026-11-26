/**
 * Device Token Cleanup Job
 *
 * Runs daily. Deletes push tokens whose `lastSeenAt` is older than DEVICE_TOKEN_TTL_DAYS
 * (default 30); registering a device refreshes `lastSeenAt` (NotificationSettingsService), so a
 * token that is still in use never goes stale. Deletion is in batches (select ids, delete by id)
 * so one run never issues a single huge statement. Logs counts only: no token, user id or
 * platform reaches a log line.
 *
 * @module Notifications
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CronLockService } from '../../../common/redis/cron-lock.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { deviceTokenCutoff, resolveDeviceTokenTtlDays } from '../config/device-token-config';

export const DEVICE_TOKEN_CLEANUP_BATCH_SIZE = 500;
/** Upper bound per run; the rest waits for the next run. */
export const DEVICE_TOKEN_CLEANUP_MAX_BATCHES = 200;

@Injectable()
export class DeviceTokenCleanupJob {
  private readonly logger = new Logger(DeviceTokenCleanupJob.name);
  private readonly ttlDays: number;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
    private readonly cronLock: CronLockService
  ) {
    this.ttlDays = resolveDeviceTokenTtlDays(config.get<string>('DEVICE_TOKEN_TTL_DAYS'));
  }

  /**
   * Daily, at night. Runs on one instance only: the others find the Redis lease held and skip.
   * A failure is logged, never thrown into the scheduler.
   */
  @Cron(CronExpression.EVERY_DAY_AT_4AM, { name: 'device-token-cleanup' })
  async handleCron(): Promise<void> {
    try {
      const outcome = await this.cronLock.runExclusive('device-token-cleanup', () => this.run());
      if (!outcome.acquired) {
        this.logger.log('Device token cleanup skipped: another instance holds the lock');
      }
    } catch (error) {
      const name = error instanceof Error ? error.name : typeof error;
      this.logger.error(`Device token cleanup failed: ${name}`);
    }
  }

  /** Returns the number of tokens deleted. A concurrent call in the same process is a no-op. */
  async run(now: Date = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let deleted = 0;
    try {
      const cutoff = deviceTokenCutoff(now, this.ttlDays);
      for (let batch = 0; batch < DEVICE_TOKEN_CLEANUP_MAX_BATCHES; batch++) {
        const stale = await this.prisma.deviceToken.findMany({
          where: { lastSeenAt: { lt: cutoff } },
          orderBy: { lastSeenAt: 'asc' },
          take: DEVICE_TOKEN_CLEANUP_BATCH_SIZE,
          select: { id: true },
        });
        if (stale.length === 0) break;
        const { count } = await this.prisma.deviceToken.deleteMany({
          where: { id: { in: stale.map((row) => row.id) }, lastSeenAt: { lt: cutoff } },
        });
        deleted += count;
        if (stale.length < DEVICE_TOKEN_CLEANUP_BATCH_SIZE) break;
      }
    } finally {
      this.running = false;
    }
    this.logger.log(
      `Device token cleanup finished: ${deleted} stale tokens deleted (older than ${this.ttlDays} days)`
    );
    return deleted;
  }
}
