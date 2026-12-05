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
 * Errors are HTTP errors (nothing is returned as `success: false`):
 * - 400 invalid message, or a signal to yourself
 * - 403 sender has no verified email/phone (or the sender account is not active)
 * - 404 target missing / inactive / deleted / blocked either way (all look the same)
 * - 409 a signal to this user was already sent
 * - 429 daily limit reached
 *
 * Day and likes (T-197): "today" is the sender's own day (`User.timezone`, UTC when unset),
 * the same one the like allowance uses. A signal creates no `Like` row, so it spends none of
 * the daily like picks and the like allowance cannot be reached through it; its own limit
 * (1 free / 5 Premium) is separate.
 *
 * Abuse guards:
 * - Same target rules as discovery `likeProfile`. Ids are compared lowercase (Postgres
 *   treats UUID case-insensitively) and the looked-up target row must not be the sender.
 * - The sender needs a verified email or phone.
 * - The daily limit and the receiver's karma cap are checked and written inside one
 *   transaction that holds a per-user advisory lock for the sender AND the receiver,
 *   so parallel requests cannot slip past either count.
 * - Karma is bounded (values below):
 *   * senders whose account is younger than MIN_SENDER_ACCOUNT_AGE_DAYS (7) earn nobody
 *     any karma (the signal itself is still delivered);
 *   * a sender can boost a given receiver once, ever (one signal per pair, which covers
 *     any "once per 30 days" rule);
 *   * at most RECEIVER_DAILY_KARMA_SIGNAL_CAP (3) signals per receiver per rolling 24h
 *     still earn that receiver karma;
 *   * signals can raise a score by at most KARMA_SIGNAL_MAX_GAIN (+2.0) above the
 *     default of 5.0, i.e. nothing pushes karma past KARMA_SIGNAL_CEILING (7.0). A score
 *     already at or above the ceiling is left alone. The ceiling is far below the
 *     Decimal(3,1) column max of 99.9, so a boost can never overflow the column.
 *
 * @module SyncSignalService
 */

import {
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { startOfUserDay } from '../../../common/time/user-day';
import { byCodeUnit } from '../../../common/ordering/code-unit-order';
import { loadUserDayStart } from './daily-likes';
import { NotificationsService } from '../../notifications/services/notifications.service';
import {
  ALREADY_SENT_MESSAGE,
  DEFAULT_RECEIVED_SIGNALS_LIMIT,
  FREE_DAILY_LIMIT,
  PREMIUM_DAILY_LIMIT,
  RECEIVER_DAILY_KARMA_SIGNAL_CAP,
} from './sync-signal.constants';
import type {
  AcceptSignalResult,
  ReceivedSignal,
  SendOutcome,
  SignalResult,
  SignalTarget,
} from './sync-signal.types';
import {
  buildSignalOpeningContext,
  findAcceptableSignal,
  runAcceptTransaction,
} from './sync-signal-accept';
import {
  assertCanSignal,
  assertReceiverCanAccept,
  assertTargetBelongsTo,
} from './sync-signal-guards';
import { applyKarmaBoosts, senderOldEnoughForKarma } from './sync-signal-karma';
import { findReceivedSignals } from './sync-signal-received';
import {
  createSignalInTransaction,
  getTodaySentCount,
  validateSignalMessage,
} from './sync-signal-send';
import { inSequence } from '../../../common/async/in-sequence';

// The public names of this module stay importable from here.
export * from './sync-signal.constants';
export type {
  AcceptSignalResult,
  ReceivedSignal,
  SignalResult,
  SignalTarget,
} from './sync-signal.types';

@Injectable()
export class SyncSignalService {
  private readonly logger = new Logger(SyncSignalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService
  ) {}

  /**
   * Send a Sync Signal to another user. Throws an HTTP exception on any failure.
   *
   * @param rawSenderId - ID of the sender
   * @param rawReceiverId - ID of the receiver (any UUID casing)
   * @param message - Mandatory "Why" message (10-500 chars after trimming)
   * @param isPremium - Whether sender is premium (higher daily limit)
   * @param target - Optional photo or prompt the signal was sent from (T-214); must belong to
   *   the receiver, else 400 SIGNAL_TARGET_INVALID (the same answer for an unknown id)
   */
  async sendSignal(
    rawSenderId: string,
    rawReceiverId: string,
    message: string,
    isPremium: boolean = false,
    target?: SignalTarget
  ): Promise<SignalResult> {
    const senderId = rawSenderId.toLowerCase();
    const requestedReceiverId = rawReceiverId.toLowerCase();

    const trimmedMessage = validateSignalMessage(message);

    const { senderCreatedAt, senderTimezone, receiverId } = await assertCanSignal(
      this.prisma,
      senderId,
      requestedReceiverId
    );
    if (target) await assertTargetBelongsTo(this.prisma, receiverId, target);
    // "Today" is the sender's own day (their timezone, else UTC), the same day the likes use
    const dayStart = startOfUserDay(new Date(), senderTimezone);

    const dailyLimit = isPremium ? PREMIUM_DAILY_LIMIT : FREE_DAILY_LIMIT;

    let outcome: SendOutcome;
    try {
      outcome = await this.prisma.$transaction(async (tx) => {
        // Serialise every send that touches either user: the daily-limit count and the
        // receiver's 24h karma count below are only trustworthy while nobody else can
        // create a signal for them.
        await this.lockUsers(tx, [senderId, receiverId]);

        return createSignalInTransaction(tx, {
          senderId,
          receiverId,
          message: trimmedMessage,
          target,
          dayStart,
          dailyLimit,
        });
      });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if ((error as { code?: string } | null)?.code === 'P2002') {
        throw new ConflictException(ALREADY_SENT_MESSAGE);
      }
      this.logger.error(`Failed to send Sync Signal: ${String(error)}`);
      throw new InternalServerErrorException('Failed to send Sync Signal. Please try again.');
    }

    // Karma is a bonus: it must never turn a delivered signal into a failed send.
    // (Outside the transaction on purpose: a failing statement would abort it.)
    try {
      if (senderOldEnoughForKarma(senderCreatedAt)) {
        await applyKarmaBoosts(
          this.prisma,
          this.logger,
          senderId,
          receiverId,
          outcome.receivedLast24h < RECEIVER_DAILY_KARMA_SIGNAL_CAP
        );
      }
    } catch (error) {
      this.logger.error(`Failed to apply Sync Signal karma: ${String(error)}`);
    }

    this.logger.log(`Sync Signal sent: ${senderId} → ${receiverId}`);

    return {
      success: true,
      signalId: outcome.signalId,
      remainingToday: dailyLimit - outcome.todaySentCount - 1,
    };
  }

  /**
   * Get signals received by a user.
   * Senders that are inactive/deleted, or in a block with the receiver (either
   * direction), are filtered out.
   */
  getReceivedSignals(
    userId: string,
    limit: number = DEFAULT_RECEIVED_SIGNALS_LIMIT
  ): Promise<ReceivedSignal[]> {
    return findReceivedSignals(this.prisma, userId, limit);
  }

  /**
   * Accept a received Sync Signal (T-225): ACTIVE match + conversation + signal answered, in one
   * transaction. Only the receiver; every other failure about the signal or the sender is the
   * same 404, so nothing leaks. A paused receiver gets 409 PROFILE_PAUSED, an inactive one 403.
   * Idempotent: a repeat returns the same match and conversation (no second push). A BLOCKED or
   * UNMATCHED pair is not revived. Spends no daily like and no signal.
   */
  async acceptSignal(
    rawReceiverId: string,
    signalId: string,
    options: { beforeNewMatch?: () => Promise<void> } = {}
  ): Promise<AcceptSignalResult> {
    const receiverId = rawReceiverId.toLowerCase();
    await assertReceiverCanAccept(this.prisma, receiverId);

    const signal = await findAcceptableSignal(this.prisma, signalId, receiverId);
    const senderId = signal.fromUserId.toLowerCase();

    const [user1Id, user2Id] = [senderId, receiverId].sort(byCodeUnit) as [string, string];
    // Gates that only apply to a new match (the Your Turn cap) run after the 404/403/409 checks
    // above, so a repeat accept of an existing ACTIVE match always returns the same ids.
    if (options.beforeNewMatch) {
      const prior = await this.prisma.match.findUnique({
        where: { user1Id_user2Id: { user1Id, user2Id } },
        select: { status: true },
      });
      if (!prior) await options.beforeNewMatch();
    }

    const outcome = await runAcceptTransaction(this.prisma, {
      signal,
      senderId,
      receiverId,
      user1Id,
      user2Id,
    });

    this.logger.log(`Sync Signal accepted: ${senderId} <-> ${receiverId}`);
    if (outcome.created) {
      // After commit, fire-and-forget: a push failure never affects the accept.
      void this.notifications
        .notifyNewMatch(user1Id, user2Id, outcome.matchId)
        .catch((error: unknown) => this.logger.warn(`Match push failed: ${String(error)}`));
    }

    const openingContext = await buildSignalOpeningContext(
      this.prisma,
      signal,
      senderId,
      receiverId
    );
    return {
      success: true,
      matchId: outcome.matchId,
      conversationId: outcome.conversationId,
      ...(openingContext ? { openingContext } : {}),
    };
  }

  /**
   * Get remaining signals for today
   */
  async getRemainingSignals(userId: string, isPremium: boolean): Promise<number> {
    const dayStart = await loadUserDayStart(this.prisma, userId);
    const todaySentCount = await getTodaySentCount(userId, this.prisma, dayStart);
    const dailyLimit = isPremium ? PREMIUM_DAILY_LIMIT : FREE_DAILY_LIMIT;
    return Math.max(0, dailyLimit - todaySentCount);
  }

  /**
   * Per-user advisory xact locks in code-unit id order, so mutual signals never deadlock.
   */
  private async lockUsers(tx: Pick<PrismaService, '$queryRaw'>, userIds: string[]): Promise<void> {
    // One lock statement at a time: the order of the ids is the deadlock protection
    await inSequence([...new Set(userIds)].sort(byCodeUnit), (id) => {
      const key = `syncsignal:${id}`;
      return tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${key}))) AS advisory`;
    });
  }
}
