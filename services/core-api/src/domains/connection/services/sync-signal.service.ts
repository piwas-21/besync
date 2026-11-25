/**
 * Sync Signal Service
 *
 * BeSync's enhanced "Super Like" feature.
 * Differentiators vs competitors:
 * - 1 FREE/day (Tinder: Premium only, Hinge: 1/week)
 * - Mandatory "Why" message (intentionality)
 * - Karma boost for sender (+0.2) and receiver (+0.5)
 * - 7-day expiration (urgency without pressure)
 *
 * @module SyncSignalService
 */

import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';

// Limits
export const FREE_DAILY_LIMIT = 1;
export const PREMIUM_DAILY_LIMIT = 5;
const MIN_MESSAGE_LENGTH = 10;
const SIGNAL_EXPIRY_DAYS = 7;

// Karma rewards
const SENDER_KARMA_BOOST = 0.2;
const RECEIVER_KARMA_BOOST = 0.5;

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
   * @param message - Mandatory "Why" message (min 10 chars)
   * @param isPremium - Whether sender is premium (higher daily limit)
   */
  async sendSignal(
    senderId: string,
    receiverId: string,
    message: string,
    isPremium: boolean = false,
  ): Promise<SignalResult> {
    // Validate message
    if (!message || message.trim().length === 0) {
      return { success: false, error: 'Sync Signal message is required' };
    }

    if (message.trim().length < MIN_MESSAGE_LENGTH) {
      return {
        success: false,
        error: `Message must be at least ${MIN_MESSAGE_LENGTH} characters`,
      };
    }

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

    // Check for existing signal to this user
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

    // Create signal
    try {
      const signal = await this.prisma.syncSignal.create({
        data: {
          fromUserId: senderId,
          toUserId: receiverId,
          message: message.trim(),
          expiresAt: new Date(Date.now() + SIGNAL_EXPIRY_DAYS * 24 * 60 * 60 * 1000),
        },
      });

      // Apply Karma boosts
      await this.applyKarmaBoosts(senderId, receiverId);

      this.logger.log(`Sync Signal sent: ${senderId} → ${receiverId}`);

      return {
        success: true,
        signalId: signal.id,
        remainingToday: dailyLimit - todaySentCount - 1,
      };
    } catch (error) {
      this.logger.error(`Failed to send Sync Signal: ${error}`);
      return {
        success: false,
        error: 'Failed to send Sync Signal. Please try again.',
      };
    }
  }

  /**
   * Get signals received by a user
   */
  async getReceivedSignals(userId: string): Promise<ReceivedSignal[]> {
    const signals = await this.prisma.syncSignal.findMany({
      where: {
        toUserId: userId,
        expiresAt: { gt: new Date() }, // Only non-expired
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
   * Apply Karma boosts to sender and receiver
   */
  private async applyKarmaBoosts(
    senderId: string,
    receiverId: string,
  ): Promise<void> {
    // Boost sender's profile karma
    await this.prisma.profile.update({
      where: { userId: senderId },
      data: { karmaScore: { increment: SENDER_KARMA_BOOST } },
    });

    // Boost receiver's profile karma
    await this.prisma.profile.update({
      where: { userId: receiverId },
      data: { karmaScore: { increment: RECEIVER_KARMA_BOOST } },
    });

    this.logger.log(
      `Karma applied: sender +${SENDER_KARMA_BOOST}, receiver +${RECEIVER_KARMA_BOOST}`,
    );
  }
}
