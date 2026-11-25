/**
 * Sync Signal Service
 *
 * BeSync's enhanced "Super Like" feature.
 * Differentiators vs competitors:
 * - 1 FREE/day (Tinder: Premium only, Hinge: 1/week)
 * - Mandatory "Why" message (intentionality)
 * - Karma boost for sender (+0.2) and receiver (+0.5), both bounded (see below)
 * - 7-day expiration (urgency without pressure)
 *
 * Abuse guards:
 * - Same target rules as discovery `likeProfile`: the target must exist, be ACTIVE and
 *   not deleted, and must not be in a block with the sender (either direction). All of
 *   those look like a missing user (404) so a block is never revealed. Self -> 400.
 * - The sender needs a verified email or phone (403 otherwise).
 * - Karma is bounded: one signal per sender/receiver pair ever (so a sender can never
 *   boost the same receiver twice, which covers any "once per 30 days" rule), at most
 *   RECEIVER_DAILY_KARMA_SIGNAL_CAP boosted signals per receiver per rolling 24h, and
 *   signal karma stops counting at KARMA_SIGNAL_CEILING.
 *
 * @module SyncSignalService
 */

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  MAX_SIGNAL_MESSAGE_LENGTH,
  MIN_SIGNAL_MESSAGE_LENGTH,
} from '../dto/sync-signal.dto';

// Limits
export const FREE_DAILY_LIMIT = 1;
export const PREMIUM_DAILY_LIMIT = 5;
const SIGNAL_EXPIRY_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

// Karma rewards
const SENDER_KARMA_BOOST = 0.2;
const RECEIVER_KARMA_BOOST = 0.5;
/** Max signals per receiver per rolling 24h that still earn the receiver karma. */
export const RECEIVER_DAILY_KARMA_SIGNAL_CAP = 3;
/** Signals never push a karma score above this (well under the Decimal(3,1) max of 99.9). */
export const KARMA_SIGNAL_CEILING = 10;
/** Largest value the profiles.karma_score Decimal(3,1) column can hold. */
export const KARMA_COLUMN_MAX = 99.9;

export const SIGNAL_VERIFICATION_REQUIRED_MESSAGE =
  'Verify your email or phone number before sending Sync Signals';

export interface SignalResult {
  success: boolean;
  signalId?: string;
  error?: string;
  remainingToday?: number;
}

export interface ReceivedSignal {
  id: string;
  fromUserId: string;
  message: string;
  createdAt: Date;
  senderName?: string;
  senderPhoto?: string;
}

@Injectable()
export class SyncSignalService {
  private readonly logger = new Logger(SyncSignalService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Send a Sync Signal to another user
   *
   * @param senderId - ID of the sender
   * @param receiverId - ID of the receiver
   * @param message - Mandatory "Why" message (10-500 chars after trimming)
   * @param isPremium - Whether sender is premium (higher daily limit)
   */
  async sendSignal(
    senderId: string,
    receiverId: string,
    message: string,
    isPremium: boolean = false,
  ): Promise<SignalResult> {
    // Validate message
    const trimmedMessage = typeof message === 'string' ? message.trim() : '';
    if (trimmedMessage.length === 0) {
      return { success: false, error: 'Sync Signal message is required' };
    }

    if (trimmedMessage.length < MIN_SIGNAL_MESSAGE_LENGTH) {
      return {
        success: false,
        error: `Message must be at least ${MIN_SIGNAL_MESSAGE_LENGTH} characters`,
      };
    }

    if (trimmedMessage.length > MAX_SIGNAL_MESSAGE_LENGTH) {
      return {
        success: false,
        error: `Message must be at most ${MAX_SIGNAL_MESSAGE_LENGTH} characters`,
      };
    }

    await this.assertCanSignal(senderId, receiverId);

    // Check daily limit
    const todaySentCount = await this.getTodaySentCount(senderId);
    const dailyLimit = isPremium ? PREMIUM_DAILY_LIMIT : FREE_DAILY_LIMIT;

    if (todaySentCount >= dailyLimit) {
      return {
        success: false,
        error: `You have reached your daily limit of ${dailyLimit} Sync Signal(s)`,
        remainingToday: 0,
      };
    }

    // Check for existing signal to this user (lifetime: one signal per pair)
    const existingSignal = await this.prisma.syncSignal.findFirst({
      where: {
        fromUserId: senderId,
        toUserId: receiverId,
      },
    });

    if (existingSignal) {
      return {
        success: false,
        error: 'You have already sent a Sync Signal to this user',
      };
    }

    // How many signals this receiver already got in the last 24h (decides whether
    // this one still earns them karma). Read before the create so it is not counted.
    const receivedLast24h = await this.prisma.syncSignal.count({
      where: {
        toUserId: receiverId,
        createdAt: { gte: new Date(Date.now() - DAY_MS) },
      },
    });

    // Create signal
    let signal: { id: string };
    try {
      signal = await this.prisma.syncSignal.create({
        data: {
          fromUserId: senderId,
          toUserId: receiverId,
          message: trimmedMessage,
          expiresAt: new Date(Date.now() + SIGNAL_EXPIRY_DAYS * DAY_MS),
        },
      });
    } catch (error) {
      if ((error as { code?: string } | null)?.code === 'P2002') {
        // Lost a race against a concurrent send to the same user.
        return {
          success: false,
          error: 'You have already sent a Sync Signal to this user',
        };
      }
      this.logger.error(`Failed to send Sync Signal: ${error}`);
      return {
        success: false,
        error: 'Failed to send Sync Signal. Please try again.',
      };
    }

    // Karma is a bonus: it must never turn a delivered signal into a failed send.
    try {
      await this.applyKarmaBoosts(
        senderId,
        receiverId,
        receivedLast24h < RECEIVER_DAILY_KARMA_SIGNAL_CAP,
      );
    } catch (error) {
      this.logger.error(`Failed to apply Sync Signal karma: ${error}`);
    }

    this.logger.log(`Sync Signal sent: ${senderId} → ${receiverId}`);

    return {
      success: true,
      signalId: signal.id,
      remainingToday: dailyLimit - todaySentCount - 1,
    };
  }

  /**
   * Get signals received by a user.
   * Senders that are inactive/deleted, or in a block with the receiver (either
   * direction), are filtered out.
   */
  async getReceivedSignals(userId: string): Promise<ReceivedSignal[]> {
    const signals = await this.prisma.syncSignal.findMany({
      where: {
        toUserId: userId,
        expiresAt: { gt: new Date() }, // Only non-expired
        fromUser: {
          accountStatus: 'ACTIVE',
          deletedAt: null,
          // sender blocked the receiver
          blocks: { none: { blockedUserId: userId } },
          // receiver blocked the sender
          blockedBy: { none: { blockerUserId: userId } },
        },
      },
      include: {
        fromUser: {
          select: {
            id: true,
            profile: {
              select: {
                displayName: true,
                photos: {
                  where: { isPrimary: true },
                  select: { url: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return signals.map((s) => ({
      id: s.id,
      fromUserId: s.fromUserId,
      message: s.message,
      createdAt: s.createdAt,
      senderName: s.fromUser?.profile?.displayName,
      senderPhoto: s.fromUser?.profile?.photos?.[0]?.url,
    }));
  }

  /**
   * Get remaining signals for today
   */
  async getRemainingSignals(userId: string, isPremium: boolean): Promise<number> {
    const todaySentCount = await this.getTodaySentCount(userId);
    const dailyLimit = isPremium ? PREMIUM_DAILY_LIMIT : FREE_DAILY_LIMIT;
    return Math.max(0, dailyLimit - todaySentCount);
  }

  /**
   * Same gate as discovery `likeProfile`, plus sender verification.
   * Self -> 400; inactive or unverified sender -> 403;
   * missing/inactive/deleted/blocked target -> 404.
   */
  private async assertCanSignal(senderId: string, receiverId: string): Promise<void> {
    if (senderId === receiverId) {
      throw new BadRequestException('You cannot send a Sync Signal to yourself');
    }

    const sender = await this.prisma.user.findUnique({
      where: { id: senderId },
      select: {
        accountStatus: true,
        deletedAt: true,
        emailVerified: true,
        phoneVerified: true,
      },
    });

    if (!sender || sender.accountStatus !== 'ACTIVE' || sender.deletedAt) {
      throw new ForbiddenException('Your account cannot send Sync Signals');
    }
    if (!sender.emailVerified && !sender.phoneVerified) {
      throw new ForbiddenException(SIGNAL_VERIFICATION_REQUIRED_MESSAGE);
    }

    const target = await this.prisma.user.findUnique({
      where: { id: receiverId },
      select: { accountStatus: true, deletedAt: true },
    });

    // Inactive accounts and blocked pairs (either direction) look the same as a
    // missing user, so a signal can never reveal a block.
    if (!target || target.accountStatus !== 'ACTIVE' || target.deletedAt) {
      throw new NotFoundException('User not found');
    }

    const block = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerUserId: senderId, blockedUserId: receiverId },
          { blockerUserId: receiverId, blockedUserId: senderId },
        ],
      },
      select: { id: true },
    });
    if (block) {
      throw new NotFoundException('User not found');
    }
  }

  /**
   * Get count of signals sent today
   */
  private async getTodaySentCount(userId: string): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    return this.prisma.syncSignal.count({
      where: {
        fromUserId: userId,
        createdAt: { gte: startOfDay },
      },
    });
  }

  /**
   * Apply Karma boosts to sender and receiver.
   * The receiver boost is skipped once the receiver hit the daily cap.
   */
  private async applyKarmaBoosts(
    senderId: string,
    receiverId: string,
    receiverEligible: boolean,
  ): Promise<void> {
    await this.boostKarma(senderId, SENDER_KARMA_BOOST);

    if (receiverEligible) {
      await this.boostKarma(receiverId, RECEIVER_KARMA_BOOST);
    }

    this.logger.log(
      `Karma applied: sender +${SENDER_KARMA_BOOST}, receiver ${
        receiverEligible ? `+${RECEIVER_KARMA_BOOST}` : 'capped (daily limit)'
      }`,
    );
  }

  /**
   * Add `boost` to a user's karma without ever exceeding the ceiling (and so never
   * overflowing the Decimal(3,1) column). Two atomic conditional updates, no read first:
   * a plain increment while there is room, otherwise a clamp up to the ceiling. A score
   * already at/above the ceiling is left alone.
   */
  private async boostKarma(userId: string, boost: number): Promise<void> {
    const ceiling = Math.min(KARMA_SIGNAL_CEILING, KARMA_COLUMN_MAX);
    const room = Number((ceiling - boost).toFixed(1));

    const incremented = await this.prisma.profile.updateMany({
      where: { userId, karmaScore: { lte: room } },
      data: { karmaScore: { increment: boost } },
    });
    if (incremented.count > 0) return;

    await this.prisma.profile.updateMany({
      where: { userId, karmaScore: { gt: room, lt: ceiling } },
      data: { karmaScore: ceiling },
    });
  }
}
