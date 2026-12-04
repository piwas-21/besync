/**
 * Write side of accepting a Sync Signal (T-225): match + conversation + signal answered.
 */

import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  attachOpeningItems,
  pickOpeningContext,
  type OpeningContext,
} from './like-opening-context';
import { isBlockedPair } from './sync-signal-guards';
import { SIGNAL_NOT_FOUND } from './sync-signal.constants';

export interface AcceptTransactionInput {
  signal: { id: string; responded: boolean; readAt: Date | null };
  senderId: string;
  receiverId: string;
  user1Id: string;
  user2Id: string;
}

export interface AcceptTransactionOutcome {
  matchId: string;
  conversationId: string;
  created: boolean;
}

function runAcceptOnce(
  prisma: PrismaService,
  input: AcceptTransactionInput
): Promise<AcceptTransactionOutcome> {
  const { signal, senderId, receiverId, user1Id, user2Id } = input;
  return prisma.$transaction(async (tx) => {
    // A block filed since the first check writes nothing (same as discovery likeProfile).
    if (await isBlockedPair(tx, senderId, receiverId)) {
      throw new NotFoundException(SIGNAL_NOT_FOUND);
    }
    const existing = await tx.match.findUnique({
      where: { user1Id_user2Id: { user1Id, user2Id } },
      select: { id: true, status: true },
    });
    // A BLOCKED or UNMATCHED match is not revived.
    if (existing && existing.status !== 'ACTIVE') {
      throw new NotFoundException(SIGNAL_NOT_FOUND);
    }
    // create (not upsert) when none exists: a parallel accept that won the race raises
    // P2002 here, the retry then finds its row, and only one request pushes.
    const match =
      existing ??
      (await tx.match.create({
        data: { user1: { connect: { id: user1Id } }, user2: { connect: { id: user2Id } } },
        select: { id: true, status: true },
      }));
    if (match.status !== 'ACTIVE') {
      throw new NotFoundException(SIGNAL_NOT_FOUND);
    }
    const conversation = await tx.conversation.upsert({
      where: { matchId: match.id },
      update: {},
      create: { matchId: match.id },
    });
    if (!signal.responded) {
      await tx.syncSignal.update({
        where: { id: signal.id },
        data: { responded: true, isRead: true, readAt: signal.readAt ?? new Date() },
      });
    }
    return { matchId: match.id, conversationId: conversation.id, created: !existing };
  });
}

/** Runs the accept transaction, once more when a parallel accept won the create race (P2002). */
export async function runAcceptTransaction(
  prisma: PrismaService,
  input: AcceptTransactionInput
): Promise<AcceptTransactionOutcome> {
  try {
    return await runAcceptOnce(prisma, input);
  } catch (error) {
    if ((error as { code?: string } | null)?.code !== 'P2002') throw error;
    // A parallel accept created the match or conversation first: run again, it now finds them.
    return runAcceptOnce(prisma, input);
  }
}

/**
 * The signal an accept acts on, or the one uniform 404: missing, not the receiver's, expired,
 * sender inactive/deleted/paused, or a block between the pair.
 */
export async function findAcceptableSignal(
  prisma: PrismaService,
  signalId: string,
  receiverId: string
) {
  const signal = await prisma.syncSignal.findUnique({
    where: { id: signalId },
    select: {
      id: true,
      fromUserId: true,
      toUserId: true,
      message: true,
      targetType: true,
      targetId: true,
      expiresAt: true,
      responded: true,
      readAt: true,
      createdAt: true,
      fromUser: { select: { accountStatus: true, deletedAt: true, profilePausedAt: true } },
    },
  });
  const sender = signal?.fromUser;
  if (
    !signal ||
    signal.toUserId.toLowerCase() !== receiverId ||
    signal.expiresAt.getTime() <= Date.now() ||
    !sender ||
    sender.accountStatus !== 'ACTIVE' ||
    sender.deletedAt ||
    sender.profilePausedAt
  ) {
    throw new NotFoundException(SIGNAL_NOT_FOUND);
  }
  if (await isBlockedPair(prisma, signal.fromUserId.toLowerCase(), receiverId)) {
    throw new NotFoundException(SIGNAL_NOT_FOUND);
  }
  return signal;
}

/** The opening context of the new match, with the reacted item (it belongs to the receiver). */
export async function buildSignalOpeningContext(
  prisma: PrismaService,
  signal: { message: string; targetType: string | null; targetId: string | null; createdAt: Date },
  senderId: string,
  receiverId: string
): Promise<OpeningContext | undefined> {
  const base = pickOpeningContext([
    {
      fromUserId: senderId,
      note: signal.message,
      targetType: signal.targetType,
      targetId: signal.targetId,
      createdAt: signal.createdAt,
    },
  ]);
  const [context] = await attachOpeningItems(prisma, [{ context: base, ownerUserId: receiverId }]);
  return context ? { ...context, source: 'signal' as const } : undefined;
}
