/**
 * Evenings ("availability") of the date plan service (T-071): replacing a user's set under the
 * per-day change limit and the distinct-dates cap, and reading the overlap. A plain class owned by
 * the service (not a Nest provider); the caller has already checked the participant.
 *
 * @module Communication/DatePlanner
 */

import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import type { Logger } from '@nestjs/common';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import type { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import { amsterdamToday, formatDay, parseDay, plannerWindow } from '../date-planner/amsterdam-time';
import {
  AVAILABILITY_DISTINCT_DATES_PER_DAY,
  AvailabilityDateCap,
  DateCapReservation,
} from '../date-planner/availability-date-cap.service';
import type { AvailabilityView } from '../dto';
import {
  AVAILABILITY_CHANGES_PER_DAY,
  AVAILABILITY_CHANGE_LIMIT,
  AVAILABILITY_DATE_LIMIT,
  AVAILABILITY_LIMIT_WINDOW_MS,
} from './date-plan.shared';

export class DateAvailabilityStore {
  constructor(
    private readonly prisma: PrismaService,
    private readonly windows: SlidingWindowService,
    private readonly dateCap: AvailabilityDateCap,
    private readonly logger: Logger
  ) {}

  async replace(
    userId: string,
    otherUserId: string,
    conversationId: string,
    dates: string[],
    now: Date
  ): Promise<AvailabilityView> {
    const window = plannerWindow(now);

    const days = dates.map((day) => {
      const parsed = parseDay(day);
      if (!parsed) throw new BadRequestException(`${day} is not a valid date`);
      if (day < window.from || day > window.to) {
        throw new BadRequestException(`Dates must be between ${window.from} and ${window.to}`);
      }
      return parsed;
    });
    if (new Set(dates).size !== dates.length) {
      throw new BadRequestException('Dates must be unique');
    }

    // Seeing the overlap after every change would let a user probe the other set one day at a
    // time: only a few changes per Amsterdam day. Counted once the input is valid.
    const limitKey = `date-availability:${conversationId}:${userId}:${amsterdamToday(now)}`;
    const slot = await this.windows.tryConsume(
      limitKey,
      AVAILABILITY_CHANGES_PER_DAY,
      AVAILABILITY_LIMIT_WINDOW_MS
    );
    if (!slot.allowed) {
      throw new HttpException(
        {
          statusCode: 429,
          error: 'Too Many Requests',
          message: 'You can change your evenings 3 times a day',
          code: AVAILABILITY_CHANGE_LIMIT,
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    // Distinct dates per day: atomic check-and-count, after the change slot so a request that hit
    // the change limit adds nothing; a rejected or failed request gives back both.
    const capKey = `${conversationId}:${userId}:${amsterdamToday(now)}`;
    const reservation = await this.reserveDates(capKey, dates, limitKey, slot.token);

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.dateAvailability.deleteMany({ where: { conversationId, userId } });
        // skipDuplicates: two parallel replaces may both insert the same day (unique key)
        await tx.dateAvailability.createMany({
          data: days.map((date) => ({ conversationId, userId, date })),
          skipDuplicates: true,
        });
      });
    } catch (error) {
      if (slot.token) await this.windows.refund(limitKey, slot.token);
      await this.releaseUnstoredDates(capKey, reservation, userId, conversationId);
      throw error;
    }
    return this.view(userId, otherUserId, conversationId, now);
  }

  /** `{ myDates, overlap }`: the other person's own set is read here and never leaves it. */
  async view(
    userId: string,
    otherUserId: string,
    conversationId: string,
    now: Date
  ): Promise<AvailabilityView> {
    const window = plannerWindow(now);
    const rows = await this.prisma.dateAvailability.findMany({
      where: {
        conversationId,
        userId: { in: [userId, otherUserId] },
        date: { gte: parseDay(window.from)!, lte: parseDay(window.to)! },
      },
      select: { userId: true, date: true },
      orderBy: { date: 'asc' },
    });
    const mine = rows.filter((r) => r.userId === userId).map((r) => formatDay(r.date));
    const theirs = new Set(
      rows.filter((r) => r.userId === otherUserId).map((r) => formatDay(r.date))
    );
    return { myDates: mine, overlap: mine.filter((day) => theirs.has(day)) };
  }

  /**
   * After a failed write: give back only the dates this request added that are not in the set the
   * user has stored now (those may have been counted by an earlier request). If the stored set
   * cannot be read, nothing is released: the strict side.
   */
  private async releaseUnstoredDates(
    capKey: string,
    reservation: DateCapReservation,
    userId: string,
    conversationId: string
  ): Promise<void> {
    try {
      const rows = await this.prisma.dateAvailability.findMany({
        where: { conversationId, userId },
        select: { date: true },
      });
      const stored = new Set(rows.map((r) => formatDay(r.date)));
      const added = reservation.added.filter((day) => !stored.has(day));
      await this.dateCap.release(capKey, { added, store: reservation.store });
    } catch (error) {
      this.logger.warn(`Date cap release skipped: ${(error as Error)?.name ?? 'error'}`);
    }
  }

  /** Count the dates toward today's cap; over the cap gives the change slot back and throws 429. */
  private async reserveDates(
    capKey: string,
    dates: readonly string[],
    limitKey: string,
    slotToken: string | undefined
  ) {
    const giveBackSlot = async () => {
      if (slotToken) await this.windows.refund(limitKey, slotToken);
    };
    let reservation;
    try {
      reservation = await this.dateCap.reserve(capKey, dates, AVAILABILITY_DISTINCT_DATES_PER_DAY);
    } catch (error) {
      await giveBackSlot();
      throw error;
    }
    if (!reservation.allowed) {
      await giveBackSlot();
      throw new HttpException(
        {
          statusCode: 429,
          error: 'Too Many Requests',
          message: `You can pick at most ${AVAILABILITY_DISTINCT_DATES_PER_DAY} different evenings a day`,
          code: AVAILABILITY_DATE_LIMIT,
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }
    return reservation;
  }
}
