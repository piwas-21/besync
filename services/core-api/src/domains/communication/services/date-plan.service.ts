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
  ForbiddenException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import { SafetyEventsService } from '../../safety/services/safety-events.service';
import { amsterdamInstant, parseDay, plannerWindow } from '../date-planner/amsterdam-time';
import { AvailabilityDateCap } from '../date-planner/availability-date-cap.service';
import { cancelOpenDatePlans } from '../date-planner/cancel-open-plans';
import { AvailabilityView, CancelReasonKey, DatePlanView, ProposeDatePlanDto } from '../dto';
import { DateAvailabilityStore } from './date-plan.availability';
import { DatePlanAccess } from './date-plan.access';
import {
  CHECK_IN_WINDOW_MS,
  DAY_MS,
  DATE_PLAN_NOT_CONFIRMED,
  DatePlanChange,
  ONLY_OTHER_CAN_ANSWER,
  PLAN_READ_DAYS,
  conflict,
  toDatePlanChange,
  toDatePlanView,
} from './date-plan.shared';
import { answerPlan, cancelPlan, proposePlan } from './date-plan.transitions';

// Re-exported so existing importers of the service module keep compiling.
export {
  AVAILABILITY_CHANGES_PER_DAY,
  AVAILABILITY_CHANGE_LIMIT,
  AVAILABILITY_DATE_LIMIT,
  CHECK_IN_WINDOW_MS,
  DATE_NOT_IN_OVERLAP,
  DATE_PLAN_NOT_CONFIRMED,
  DATE_PLAN_NOT_OPEN,
  ONLY_OTHER_CAN_ANSWER,
  PLAN_READ_DAYS,
  toDatePlanView,
} from './date-plan.shared';
export type { DatePlanChange } from './date-plan.shared';

@Injectable()
export class DatePlanService implements OnModuleInit {
  private readonly logger = new Logger(DatePlanService.name);
  private readonly access: DatePlanAccess;
  private readonly availability: DateAvailabilityStore;

  constructor(
    private readonly prisma: PrismaService,
    private readonly safetyEvents: SafetyEventsService,
    windows: SlidingWindowService,
    dateCap: AvailabilityDateCap
  ) {
    this.access = new DatePlanAccess(prisma);
    this.availability = new DateAvailabilityStore(prisma, windows, dateCap, this.logger);
  }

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
    const otherUserId = await this.access.assertParticipant(userId, conversationId);
    return this.availability.replace(userId, otherUserId, conversationId, dates, now);
  }

  async getAvailability(
    userId: string,
    conversationId: string,
    now: Date = new Date()
  ): Promise<AvailabilityView> {
    const otherUserId = await this.access.assertParticipant(userId, conversationId);
    return this.availability.view(userId, otherUserId, conversationId, now);
  }

  // --- Plans ------------------------------------------------------------

  async propose(
    userId: string,
    conversationId: string,
    dto: ProposeDatePlanDto,
    now: Date = new Date()
  ): Promise<DatePlanChange> {
    const otherUserId = await this.access.assertParticipant(userId, conversationId);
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

    const { plan, message } = await this.prisma.$transaction((tx) =>
      proposePlan(tx, { userId, otherUserId, conversationId, dto, day, startsAt })
    );

    return toDatePlanChange(plan, message, userId, otherUserId);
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
    const otherUserId = await this.access.assertParticipant(userId, conversationId);
    const existing = await this.access.findPlan(conversationId, planId);
    if (existing.proposerId === userId) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Only the other person can answer a proposal',
        code: ONLY_OTHER_CAN_ANSWER,
      });
    }

    const { plan, message } = await this.prisma.$transaction((tx) =>
      answerPlan(tx, { userId, conversationId, planId, next })
    );

    return toDatePlanChange(plan, message, userId, otherUserId);
  }

  async cancel(
    userId: string,
    conversationId: string,
    planId: string,
    reasonKey?: CancelReasonKey
  ): Promise<DatePlanChange> {
    const otherUserId = await this.access.assertParticipant(userId, conversationId);
    await this.access.findPlan(conversationId, planId);

    const { plan, message } = await this.prisma.$transaction((tx) =>
      cancelPlan(tx, { userId, conversationId, planId, reasonKey })
    );

    return toDatePlanChange(plan, message, userId, otherUserId);
  }

  /** The current plan (any state, made in the last 14 days) with the caller's own check-in. */
  async getCurrentPlan(
    userId: string,
    conversationId: string,
    now: Date = new Date()
  ): Promise<DatePlanView | null> {
    await this.access.assertParticipant(userId, conversationId);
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
    await this.access.assertParticipant(userId, conversationId);
    const plan = await this.access.findPlan(conversationId, planId);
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
    return this.access.ownView(userId, planId);
  }

  async removeCheckIn(
    userId: string,
    conversationId: string,
    planId: string
  ): Promise<DatePlanView> {
    await this.access.assertParticipant(userId, conversationId);
    await this.access.findPlan(conversationId, planId);
    await this.prisma.dateCheckIn.deleteMany({ where: { planId, userId } });
    return this.access.ownView(userId, planId);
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
}
