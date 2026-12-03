/**
 * The write transactions of a date plan (T-071): propose, answer (accept/decline) and cancel.
 * Plain functions over a Prisma transaction client; participant checks happen before, in the
 * service. Each returns the stored plan and the system message written with it.
 *
 * @module Communication/DatePlanner
 */

import type { Prisma } from '../../../../prisma/generated/prisma/client';
import { OPEN_PLAN_STATES } from '../date-planner/cancel-open-plans';
import { DATE_SYSTEM_KEYS } from '../dto';
import type { CancelReasonKey, ProposeDatePlanDto } from '../dto';
import { DATE_PLAN_NOT_OPEN, conflict } from './date-plan.shared';
import {
  assertBothFree,
  assertStillActive,
  cancelOpenForReschedule,
  lockConversation,
  writeSystemMessage,
} from './date-plan.tx';

export async function proposePlan(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    otherUserId: string;
    conversationId: string;
    dto: ProposeDatePlanDto;
    day: Date;
    startsAt: Date;
  }
) {
  const { userId, otherUserId, conversationId, dto, day, startsAt } = input;
  // Lock order everywhere: conversation row first, then the plans. One proposal at a time.
  await lockConversation(tx, conversationId);
  // The checks before the transaction ran without the lock: a close or block may have won in between
  await assertStillActive(tx, conversationId);
  await assertBothFree(tx, conversationId, day, [userId, otherUserId]);
  await cancelOpenForReschedule(tx, conversationId, userId);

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
  const message = await writeSystemMessage(tx, {
    conversationId,
    senderId: userId,
    key: DATE_SYSTEM_KEYS.proposed,
    planId: created.id,
    content: `I would like to meet on ${dto.date} at ${dto.time}.`,
  });
  return { plan: created, message };
}

export async function answerPlan(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    conversationId: string;
    planId: string;
    next: 'CONFIRMED' | 'DECLINED';
  }
) {
  const { userId, conversationId, planId, next } = input;
  await lockConversation(tx, conversationId);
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
  const message = await writeSystemMessage(tx, {
    conversationId,
    senderId: userId,
    key: next === 'CONFIRMED' ? DATE_SYSTEM_KEYS.confirmed : DATE_SYSTEM_KEYS.declined,
    planId,
    content: next === 'CONFIRMED' ? 'Yes, let us meet.' : 'Thank you, but I would rather not.',
  });
  const plan = await tx.datePlan.findUniqueOrThrow({ where: { id: planId } });
  return { plan, message };
}

export async function cancelPlan(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    conversationId: string;
    planId: string;
    reasonKey?: CancelReasonKey;
  }
) {
  const { userId, conversationId, planId, reasonKey } = input;
  await lockConversation(tx, conversationId);
  const { count } = await tx.datePlan.updateMany({
    where: { id: planId, conversationId, state: { in: [...OPEN_PLAN_STATES] } },
    data: { state: 'CANCELLED', cancelReasonKey: reasonKey ?? null, cancelledBy: userId },
  });
  if (count === 0) {
    throw conflict('This plan can no longer be cancelled', DATE_PLAN_NOT_OPEN);
  }
  await tx.dateCheckIn.deleteMany({ where: { planId } });
  const message = await writeSystemMessage(tx, {
    conversationId,
    senderId: userId,
    key: DATE_SYSTEM_KEYS.cancelled,
    planId,
    reason: reasonKey,
    content: 'I have to cancel our date.',
  });
  const plan = await tx.datePlan.findUniqueOrThrow({ where: { id: planId } });
  return { plan, message };
}
