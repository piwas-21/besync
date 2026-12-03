/**
 * Transaction-scoped steps of the date plan service (T-071): the conversation row lock, the
 * still-active re-check, the overlap check, replacing open plans and writing system messages.
 * Plain functions over a Prisma transaction client.
 *
 * @module Communication/DatePlanner
 */

import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../../../prisma/generated/prisma/client';
import { CONVERSATION_CLOSED } from './chat.service';
import { OPEN_PLAN_STATES } from '../date-planner/cancel-open-plans';
import type { CancelReasonKey } from '../dto';
import { DATE_NOT_IN_OVERLAP, MESSAGE_EXPIRY_MS, conflict } from './date-plan.shared';

/** Row lock on the conversation: the first lock of every transaction that writes plans. */
export async function lockConversation(tx: Prisma.TransactionClient, conversationId: string) {
  await tx.$queryRaw`SELECT "id" FROM "conversations" WHERE "id" = ${conversationId}::uuid FOR UPDATE`;
}

/** Same answers as assertParticipant for the match state, read again under the lock. */
export async function assertStillActive(tx: Prisma.TransactionClient, conversationId: string) {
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

/** Both users must have marked `day` as free. */
export async function assertBothFree(
  tx: Prisma.TransactionClient,
  conversationId: string,
  day: Date,
  userIds: [string, string]
) {
  const free = await tx.dateAvailability.findMany({
    where: { conversationId, date: day, userId: { in: userIds } },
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
}

/** A new proposal replaces the open one (and with it the check-ins of the old plan). */
export async function cancelOpenForReschedule(
  tx: Prisma.TransactionClient,
  conversationId: string,
  userId: string
) {
  const open = await tx.datePlan.findMany({
    where: { conversationId, state: { in: [...OPEN_PLAN_STATES] } },
    select: { id: true },
  });
  if (open.length === 0) return;
  const ids = open.map((p) => p.id);
  await tx.datePlan.updateMany({
    where: { id: { in: ids } },
    data: { state: 'CANCELLED', cancelReasonKey: 'reschedule', cancelledBy: userId },
  });
  await tx.dateCheckIn.deleteMany({ where: { planId: { in: ids } } });
}

export async function writeSystemMessage(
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
