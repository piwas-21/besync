/**
 * Send side of a Sync Signal: message validation and the rows written inside the send
 * transaction (the advisory locks themselves are taken by SyncSignalService.lockUsers).
 */

import { BadRequestException, ConflictException, HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { MAX_SIGNAL_MESSAGE_LENGTH, MIN_SIGNAL_MESSAGE_LENGTH } from '../dto/sync-signal.dto';
import { ALREADY_SENT_MESSAGE, DAY_MS, SIGNAL_EXPIRY_DAYS } from './sync-signal.constants';
import type { SendOutcome, SignalTarget } from './sync-signal.types';

export type SignalDb = Pick<PrismaService, 'syncSignal'>;

/** Trims the "Why" message and enforces its length rules (400 otherwise). */
export function validateSignalMessage(message: string): string {
  const trimmedMessage = typeof message === 'string' ? message.trim() : '';
  if (trimmedMessage.length === 0) {
    throw new BadRequestException('Sync Signal message is required');
  }
  if (trimmedMessage.length < MIN_SIGNAL_MESSAGE_LENGTH) {
    throw new BadRequestException(
      `Message must be at least ${MIN_SIGNAL_MESSAGE_LENGTH} characters`
    );
  }
  if (trimmedMessage.length > MAX_SIGNAL_MESSAGE_LENGTH) {
    throw new BadRequestException(
      `Message must be at most ${MAX_SIGNAL_MESSAGE_LENGTH} characters`
    );
  }
  return trimmedMessage;
}

/**
 * Get count of signals sent since `dayStart` (the start of the sender's day, T-197)
 */
export async function getTodaySentCount(
  userId: string,
  db: SignalDb,
  dayStart: Date
): Promise<number> {
  return db.syncSignal.count({
    where: {
      fromUserId: userId,
      createdAt: { gte: dayStart },
    },
  });
}

export interface CreateSignalInput {
  senderId: string;
  receiverId: string;
  message: string;
  target?: SignalTarget;
  dayStart: Date;
  dailyLimit: number;
}

/**
 * Body of the send transaction after the locks are held: daily limit (429), one signal per pair
 * (409), the receiver's rolling 24h count (read before the create so it is not counted), create.
 */
export async function createSignalInTransaction(
  tx: SignalDb,
  input: CreateSignalInput
): Promise<SendOutcome> {
  const { senderId, receiverId, message, target, dayStart, dailyLimit } = input;
  const todaySentCount = await getTodaySentCount(senderId, tx, dayStart);
  if (todaySentCount >= dailyLimit) {
    throw new HttpException(
      `You have reached your daily limit of ${dailyLimit} Sync Signal(s)`,
      HttpStatus.TOO_MANY_REQUESTS
    );
  }

  // Lifetime: one signal per pair
  const existingSignal = await tx.syncSignal.findFirst({
    where: { fromUserId: senderId, toUserId: receiverId },
    select: { id: true },
  });
  if (existingSignal) {
    throw new ConflictException(ALREADY_SENT_MESSAGE);
  }

  // Signals this receiver got in the last 24h (decides whether this one still
  // earns them karma). Read before the create so it is not counted.
  const receivedLast24h = await tx.syncSignal.count({
    where: {
      toUserId: receiverId,
      createdAt: { gte: new Date(Date.now() - DAY_MS) },
    },
  });

  const signal = await tx.syncSignal.create({
    data: {
      fromUserId: senderId,
      toUserId: receiverId,
      message,
      targetType: target?.type ?? null,
      targetId: target?.id ?? null,
      expiresAt: new Date(Date.now() + SIGNAL_EXPIRY_DAYS * DAY_MS),
    },
  });

  return { signalId: signal.id, todaySentCount, receivedLast24h };
}
