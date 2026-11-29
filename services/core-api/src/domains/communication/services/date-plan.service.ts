/**
 * Date Plan Service (T-071)
 *
 * Shared free evenings, one date plan per conversation (propose, accept, decline, cancel) and the
 * user's own check-in time. Everything is scoped to the two participants of an ACTIVE, unblocked
 * conversation: a stranger, an unknown id and a blocked pair all answer 404 (no existence leak), a
 * conversation that was closed kindly answers 409 CONVERSATION_CLOSED.
 *
 * Privacy rules kept here:
 *  - the other person's set of evenings is never returned, only the overlap;
 *  - a check-in belongs to its owner: it is never part of what the other participant reads or of
 *    a socket payload;
 *  - blocking the other person cancels a plan silently (no message, no event).
 *
 * @module Communication/DatePlanner
 */

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import type { DatePlan, Prisma } from '../../../../prisma/generated/prisma/client';
import { SafetyEventsService } from '../../safety/services/safety-events.service';
import { CONVERSATION_CLOSED, toMessageResponseDto } from './chat.service';
import {
  amsterdamInstant,
  amsterdamToday,
  formatDay,
  parseDay,
  plannerWindow,
} from '../date-planner/amsterdam-time';
import {
  AVAILABILITY_DISTINCT_DATES_PER_DAY,
  AvailabilityDateCap,
  DateCapReservation,
} from '../date-planner/availability-date-cap.service';
import { cancelOpenDatePlans, OPEN_PLAN_STATES } from '../date-planner/cancel-open-plans';
import {
  AvailabilityView,
  CancelReasonKey,
  DATE_SYSTEM_KEYS,
  DateCheckInView,
  DatePlanView,
  MessageResponseDto,
  ProposeDatePlanDto,
} from '../dto';

export const DATE_PLAN_NOT_OPEN = 'DATE_PLAN_NOT_OPEN';
export const DATE_PLAN_NOT_CONFIRMED = 'DATE_PLAN_NOT_CONFIRMED';
export const DATE_NOT_IN_OVERLAP = 'DATE_NOT_IN_OVERLAP';
export const ONLY_OTHER_CAN_ANSWER = 'ONLY_OTHER_CAN_ANSWER';
export const AVAILABILITY_CHANGE_LIMIT = 'AVAILABILITY_CHANGE_LIMIT';
export const AVAILABILITY_DATE_LIMIT = 'AVAILABILITY_DATE_LIMIT';

/** Changes to one's evenings per user and conversation per Amsterdam day (limits overlap probing). */
export const AVAILABILITY_CHANGES_PER_DAY = 3;
const AVAILABILITY_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** A plan stays readable this long after it was made. */
export const PLAN_READ_DAYS = 14;
/** A check-in may be set from the start of the date up to this long after it. */
export const CHECK_IN_WINDOW_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** System messages fade with the rest of the chat. */
const MESSAGE_EXPIRY_MS = 24 * 60 * 60 * 1000;

export interface DatePlanChange {
  plan: DatePlanView;
  message: MessageResponseDto;
  /** Both participants, for the socket event. */
  participantIds: [string, string];
  /** The person who made the change (the one who is never pushed). */
  actorId: string;
}

type PlanWithCheckIns = DatePlan & { checkIns?: { at: Date; sentAt: Date | null }[] };

function conflict(message: string, code: string): ConflictException {
  return new ConflictException({ statusCode: 409, error: 'Conflict', message, code });
}

/** A plan as the API returns it. `checkIn` is only filled in for the caller's own row. */
export function toDatePlanView(plan: PlanWithCheckIns, withCheckIn: boolean): DatePlanView {
  const view: DatePlanView = {
    id: plan.id,
    conversationId: plan.conversationId,
    proposedBy: plan.proposerId,
    state: plan.state,
    date: formatDay(plan.date),
    time: plan.time,
    startsAt: plan.startsAt.toISOString(),
    place: plan.place,
    note: plan.note ?? null,
    cancelReasonKey: (plan.cancelReasonKey as CancelReasonKey | null) ?? null,
    cancelledBy: plan.cancelledBy ?? null,
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
  };
  if (!withCheckIn) return view;
  const own = plan.checkIns?.[0];
  const checkIn: DateCheckInView | null = own
    ? { at: own.at.toISOString(), sent: own.sentAt !== null }
    : null;
  return { ...view, checkIn };
}

@Injectable()
export class DatePlanService implements OnModuleInit {
  private readonly logger = new Logger(DatePlanService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly safetyEvents: SafetyEventsService,
    private readonly windows: SlidingWindowService,
    private readonly dateCap: AvailabilityDateCap
  ) {}

  onModuleInit(): void {
    // A block ends any plan between the two, silently. Runs on every instance; it is idempotent.
    this.safetyEvents.onUserBlocked(({ blockerUserId, blockedUserId }) => {
      void this.cancelForPair(blockerUserId, blockedUserId);
    });
  }

  // --- Availability -----------------------------------------------------

  async setAvailability(
    userId: string,
    conversationId: string,
    dates: string[],
    now: Date = new Date()
  ): Promise<AvailabilityView> {
    const otherUserId = await this.assertParticipant(userId, conversationId);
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
    return this.availabilityFor(userId, otherUserId, conversationId, now);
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

  async getAvailability(
    userId: string,
    conversationId: string,
    now: Date = new Date()
  ): Promise<AvailabilityView> {
    const otherUserId = await this.assertParticipant(userId, conversationId);
    return this.availabilityFor(userId, otherUserId, conversationId, now);
  }

  /** `{ myDates, overlap }`: the other person's own set is read here and never leaves it. */
  private async availabilityFor(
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

  // --- Plans ------------------------------------------------------------

  async propose(
    userId: string,
    conversationId: string,
    dto: ProposeDatePlanDto,
    now: Date = new Date()
  ): Promise<DatePlanChange> {
    const otherUserId = await this.assertParticipant(userId, conversationId);
    const window = plannerWindow(now);
    const day = parseDay(dto.date);
    if (!day) throw new BadRequestException('date is not a valid date');
    if (dto.date < window.from || dto.date > window.to) {
      throw new BadRequestException(`date must be between ${window.from} and ${window.to}`);
    }
    const startsAt = amsterdamInstant(dto.date, dto.time);
    if (!startsAt || startsAt.getTime() <= now.getTime()) {
      throw new BadRequestException('The date must start in the future');
    }

    const { plan, message } = await this.prisma.$transaction(async (tx) => {
      // Lock order everywhere: conversation row first, then the plans. One proposal at a time.
      await this.lockConversation(tx, conversationId);
      // The checks above ran before the lock: a close or block may have won in between
      await this.assertStillActive(tx, conversationId);

      const free = await tx.dateAvailability.findMany({
        where: { conversationId, date: day, userId: { in: [userId, otherUserId] } },
        select: { userId: true },
      });
      if (new Set(free.map((r) => r.userId)).size < 2) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'Bad Request',
          message: 'You both need to be free on that day',
          code: DATE_NOT_IN_OVERLAP,
        });
      }

      // A new proposal replaces the open one (and with it the check-ins of the old plan)
      const open = await tx.datePlan.findMany({
        where: { conversationId, state: { in: [...OPEN_PLAN_STATES] } },
        select: { id: true },
      });
      if (open.length > 0) {
        const ids = open.map((p) => p.id);
        await tx.datePlan.updateMany({
          where: { id: { in: ids } },
          data: { state: 'CANCELLED', cancelReasonKey: 'reschedule', cancelledBy: userId },
        });
        await tx.dateCheckIn.deleteMany({ where: { planId: { in: ids } } });
      }

      const created = await tx.datePlan.create({
        data: {
          conversationId,
          proposerId: userId,
          date: day,
          time: dto.time,
          startsAt,
          place: dto.place,
          note: dto.note ?? null,
        },
      });
      const systemMessage = await this.writeSystemMessage(tx, {
        conversationId,
        senderId: userId,
        key: DATE_SYSTEM_KEYS.proposed,
        planId: created.id,
        content: `I would like to meet on ${dto.date} at ${dto.time}.`,
      });
      return { plan: created, message: systemMessage };
    });

    return this.change(plan, message, userId, otherUserId);
  }

  async accept(userId: string, conversationId: string, planId: string): Promise<DatePlanChange> {
    return this.answer(userId, conversationId, planId, 'CONFIRMED');
  }

  async decline(userId: string, conversationId: string, planId: string): Promise<DatePlanChange> {
    return this.answer(userId, conversationId, planId, 'DECLINED');
  }

  private async answer(
    userId: string,
    conversationId: string,
    planId: string,
    next: 'CONFIRMED' | 'DECLINED'
  ): Promise<DatePlanChange> {
    const otherUserId = await this.assertParticipant(userId, conversationId);
    const existing = await this.findPlan(conversationId, planId);
    if (existing.proposerId === userId) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Only the other person can answer a proposal',
        code: ONLY_OTHER_CAN_ANSWER,
      });
    }

    const { plan, message } = await this.prisma.$transaction(async (tx) => {
      await this.lockConversation(tx, conversationId);
      // Compare-and-set: of two parallel answers (or an answer and a cancel) only one wins
      const { count } = await tx.datePlan.updateMany({
        where: { id: planId, conversationId, state: 'PROPOSED' },
        data: { state: next },
      });
      if (count === 0) {
        throw conflict('This proposal is no longer open', DATE_PLAN_NOT_OPEN);
      }
      // Once a date is fixed the evenings have done their job and are not kept
      if (next === 'CONFIRMED') {
        await tx.dateAvailability.deleteMany({ where: { conversationId } });
      }
      const systemMessage = await this.writeSystemMessage(tx, {
        conversationId,
        senderId: userId,
        key: next === 'CONFIRMED' ? DATE_SYSTEM_KEYS.confirmed : DATE_SYSTEM_KEYS.declined,
        planId,
        content: next === 'CONFIRMED' ? 'Yes, let us meet.' : 'Thank you, but I would rather not.',
      });
      const updated = await tx.datePlan.findUniqueOrThrow({ where: { id: planId } });
      return { plan: updated, message: systemMessage };
    });

    return this.change(plan, message, userId, otherUserId);
  }

  async cancel(
    userId: string,
    conversationId: string,
    planId: string,
    reasonKey?: CancelReasonKey
  ): Promise<DatePlanChange> {
    const otherUserId = await this.assertParticipant(userId, conversationId);
    await this.findPlan(conversationId, planId);

    const { plan, message } = await this.prisma.$transaction(async (tx) => {
      await this.lockConversation(tx, conversationId);
      const { count } = await tx.datePlan.updateMany({
        where: { id: planId, conversationId, state: { in: [...OPEN_PLAN_STATES] } },
        data: { state: 'CANCELLED', cancelReasonKey: reasonKey ?? null, cancelledBy: userId },
      });
      if (count === 0) {
        throw conflict('This plan can no longer be cancelled', DATE_PLAN_NOT_OPEN);
      }
      await tx.dateCheckIn.deleteMany({ where: { planId } });
      const systemMessage = await this.writeSystemMessage(tx, {
        conversationId,
        senderId: userId,
        key: DATE_SYSTEM_KEYS.cancelled,
        planId,
        reason: reasonKey,
        content: 'I have to cancel our date.',
      });
      const updated = await tx.datePlan.findUniqueOrThrow({ where: { id: planId } });
      return { plan: updated, message: systemMessage };
    });

    return this.change(plan, message, userId, otherUserId);
  }

  /** The current plan (any state, made in the last 14 days) with the caller's own check-in. */
  async getCurrentPlan(
    userId: string,
    conversationId: string,
    now: Date = new Date()
  ): Promise<DatePlanView | null> {
    await this.assertParticipant(userId, conversationId);
    const plan = await this.prisma.datePlan.findFirst({
      where: {
        conversationId,
        createdAt: { gte: new Date(now.getTime() - PLAN_READ_DAYS * DAY_MS) },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      // Only the caller's own check-in is ever loaded
      include: { checkIns: { where: { userId }, take: 1 } },
    });
    return plan ? toDatePlanView(plan, true) : null;
  }

  // --- Check-in ---------------------------------------------------------

  async setCheckIn(
    userId: string,
    conversationId: string,
    planId: string,
    at: string
  ): Promise<DatePlanView> {
    await this.assertParticipant(userId, conversationId);
    const plan = await this.findPlan(conversationId, planId);
    if (plan.state !== 'CONFIRMED') {
      throw conflict('A check-in needs a confirmed date', DATE_PLAN_NOT_CONFIRMED);
    }
    const when = new Date(at);
    const start = plan.startsAt.getTime();
    if (
      Number.isNaN(when.getTime()) ||
      when.getTime() < start ||
      when.getTime() > start + CHECK_IN_WINDOW_MS
    ) {
      throw new BadRequestException(
        'The check-in must be between the start of the date and 6 hours later'
      );
    }

    // Changing the time re-arms it (sentAt back to null)
    await this.prisma.dateCheckIn.upsert({
      where: { planId_userId: { planId, userId } },
      create: { planId, userId, at: when },
      update: { at: when, sentAt: null },
    });
    return this.ownView(userId, planId);
  }

  async removeCheckIn(
    userId: string,
    conversationId: string,
    planId: string
  ): Promise<DatePlanView> {
    await this.assertParticipant(userId, conversationId);
    await this.findPlan(conversationId, planId);
    await this.prisma.dateCheckIn.deleteMany({ where: { planId, userId } });
    return this.ownView(userId, planId);
  }

  private async ownView(userId: string, planId: string): Promise<DatePlanView> {
    const plan = await this.prisma.datePlan.findUniqueOrThrow({
      where: { id: planId },
      include: { checkIns: { where: { userId }, take: 1 } },
    });
    return toDatePlanView(plan, true);
  }

  // --- Block ------------------------------------------------------------

  /** Cancel every open plan between two users, silently. Never throws. */
  async cancelForPair(userA: string, userB: string): Promise<void> {
    try {
      const conversations = await this.prisma.conversation.findMany({
        where: {
          match: {
            OR: [
              { user1Id: userA, user2Id: userB },
              { user1Id: userB, user2Id: userA },
            ],
          },
        },
        select: { id: true },
      });
      if (conversations.length === 0) return;
      await cancelOpenDatePlans(this.prisma, { conversationIds: conversations.map((c) => c.id) });
    } catch (error) {
      this.logger.warn(`Date plan cancel after block failed: ${(error as Error)?.name ?? 'error'}`);
    }
  }

  // --- Helpers ----------------------------------------------------------

  /**
   * The caller must be a participant of an ACTIVE conversation with no block and two ACTIVE
   * accounts. Returns the other participant. Foreign, unknown, blocked and inactive all look the
   * same (404); a conversation closed kindly is 409.
   */
  private async assertParticipant(userId: string, conversationId: string): Promise<string> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { match: { select: { user1Id: true, user2Id: true, status: true } } },
    });
    const match = conversation?.match;
    if (!match || (match.user1Id !== userId && match.user2Id !== userId)) {
      throw new NotFoundException('Conversation not found');
    }
    const otherUserId = match.user1Id === userId ? match.user2Id : match.user1Id;

    if (match.status === 'UNMATCHED') {
      throw conflict('This conversation was closed', CONVERSATION_CLOSED);
    }
    if (match.status !== 'ACTIVE') {
      throw new NotFoundException('Conversation not found');
    }
    const [block, users] = await Promise.all([
      this.prisma.block.findFirst({
        where: {
          OR: [
            { blockerUserId: userId, blockedUserId: otherUserId },
            { blockerUserId: otherUserId, blockedUserId: userId },
          ],
        },
        select: { id: true },
      }),
      this.prisma.user.findMany({
        where: { id: { in: [userId, otherUserId] } },
        select: { id: true, accountStatus: true },
      }),
    ]);
    if (block || users.length !== 2 || users.some((u) => u.accountStatus !== 'ACTIVE')) {
      throw new NotFoundException('Conversation not found');
    }
    return otherUserId;
  }

  /** Row lock on the conversation: the first lock of every transaction that writes plans. */
  private async lockConversation(tx: Prisma.TransactionClient, conversationId: string) {
    await tx.$queryRaw`SELECT "id" FROM "conversations" WHERE "id" = ${conversationId}::uuid FOR UPDATE`;
  }

  /** Same answers as assertParticipant for the match state, read again under the lock. */
  private async assertStillActive(tx: Prisma.TransactionClient, conversationId: string) {
    const conversation = await tx.conversation.findUnique({
      where: { id: conversationId },
      select: { match: { select: { status: true } } },
    });
    const status = conversation?.match.status;
    if (status === 'UNMATCHED') {
      throw conflict('This conversation was closed', CONVERSATION_CLOSED);
    }
    if (status !== 'ACTIVE') throw new NotFoundException('Conversation not found');
  }

  private async findPlan(conversationId: string, planId: string): Promise<DatePlan> {
    const plan = await this.prisma.datePlan.findFirst({ where: { id: planId, conversationId } });
    if (!plan) throw new NotFoundException('Date plan not found');
    return plan;
  }

  private async writeSystemMessage(
    tx: Prisma.TransactionClient,
    input: {
      conversationId: string;
      senderId: string;
      key: string;
      planId: string;
      content: string;
      reason?: CancelReasonKey;
    }
  ) {
    const message = await tx.message.create({
      data: {
        conversationId: input.conversationId,
        senderId: input.senderId,
        content: input.content,
        systemKey: input.key,
        systemRef: input.planId,
        systemReason: input.reason ?? null,
        expiresAt: new Date(Date.now() + MESSAGE_EXPIRY_MS),
      },
    });
    await tx.conversation.update({
      where: { id: input.conversationId },
      data: { updatedAt: new Date() },
    });
    return message;
  }

  private change(
    plan: DatePlan,
    message: Parameters<typeof toMessageResponseDto>[0],
    userId: string,
    otherUserId: string
  ): DatePlanChange {
    return {
      plan: toDatePlanView(plan, false),
      message: toMessageResponseDto(message),
      participantIds: [userId, otherUserId],
      actorId: userId,
    };
  }
}
