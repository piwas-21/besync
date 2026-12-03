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
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { PROFILE_PAUSED } from '../../identity/dto/profile-pause.dto';
import {
  MAX_SIGNAL_MESSAGE_LENGTH,
  MIN_SIGNAL_MESSAGE_LENGTH,
  type SignalTargetType,
} from '../dto/sync-signal.dto';
import { startOfUserDay } from '../../../common/time/user-day';
import { byCodeUnit } from '../../../common/ordering/code-unit-order';
import { loadUserDayStart } from './daily-likes';
import { NotificationsService } from '../../notifications/services/notifications.service';
import {
  attachOpeningItems,
  pickOpeningContext,
  type OpeningContext,
  type OpeningItem,
} from './like-opening-context';

// Limits
/** Received signals returned when the client sends no limit. */
export const DEFAULT_RECEIVED_SIGNALS_LIMIT = 100;
export const FREE_DAILY_LIMIT = 1;
export const PREMIUM_DAILY_LIMIT = 5;
const SIGNAL_EXPIRY_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

// Karma rewards
const SENDER_KARMA_BOOST = 0.2;
const RECEIVER_KARMA_BOOST = 0.5;
/** Karma every profile starts with (schema default). */
export const KARMA_DEFAULT = 5.0;
/** Most karma that signals can ever add on top of the default. */
export const KARMA_SIGNAL_MAX_GAIN = 2.0;
/** Signals never push a karma score above this (5.0 default + 2.0 = 7.0). */
export const KARMA_SIGNAL_CEILING = KARMA_DEFAULT + KARMA_SIGNAL_MAX_GAIN;
/** Largest value the profiles.karma_score Decimal(3,1) column can hold. */
export const KARMA_COLUMN_MAX = 99.9;
/** Max signals per receiver per rolling 24h that still earn the receiver karma. */
export const RECEIVER_DAILY_KARMA_SIGNAL_CAP = 3;
/** Signals from accounts younger than this earn no karma for anyone. */
export const MIN_SENDER_ACCOUNT_AGE_DAYS = 7;

export const SIGNAL_VERIFICATION_REQUIRED_MESSAGE =
  'Verify your email or phone number before sending Sync Signals';
const ALREADY_SENT_MESSAGE = 'You have already sent a Sync Signal to this user';
/** 400 code when the item a signal points at is not the receiver's (or no longer exists). */
export const SIGNAL_TARGET_INVALID = 'SIGNAL_TARGET_INVALID';

/** The photo or prompt a signal was sent from (T-214). */
export interface SignalTarget {
  type: SignalTargetType;
  id: string;
}

export interface SignalResult {
  success: true;
  signalId: string;
  remainingToday: number;
}

export interface ReceivedSignal {
  id: string;
  fromUserId: string;
  message: string;
  createdAt: Date;
  senderName?: string;
  senderPhoto?: string;
  targetType: SignalTargetType | null;
  targetId: string | null;
  /** The reacted photo or prompt, only when it still exists and belongs to the receiver. */
  item?: OpeningItem;
}

export interface AcceptSignalResult {
  success: true;
  matchId: string;
  conversationId: string;
  openingContext?: OpeningContext;
}

const SIGNAL_NOT_FOUND = 'Sync Signal not found';

/** What the send transaction decided, returned to apply karma after it commits. */
interface SendOutcome {
  signalId: string;
  todaySentCount: number;
  receivedLast24h: number;
}

type SignalDb = Pick<PrismaService, 'syncSignal'>;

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

    // Validate message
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

    const { senderCreatedAt, senderTimezone, receiverId } = await this.assertCanSignal(
      senderId,
      requestedReceiverId
    );
    if (target) await this.assertTargetBelongsTo(receiverId, target);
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

        const todaySentCount = await this.getTodaySentCount(senderId, tx, dayStart);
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
            message: trimmedMessage,
            targetType: target?.type ?? null,
            targetId: target?.id ?? null,
            expiresAt: new Date(Date.now() + SIGNAL_EXPIRY_DAYS * DAY_MS),
          },
        });

        return { signalId: signal.id, todaySentCount, receivedLast24h };
      });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if ((error as { code?: string } | null)?.code === 'P2002') {
        throw new ConflictException(ALREADY_SENT_MESSAGE);
      }
      this.logger.error(`Failed to send Sync Signal: ${error}`);
      throw new InternalServerErrorException('Failed to send Sync Signal. Please try again.');
    }

    // Karma is a bonus: it must never turn a delivered signal into a failed send.
    // (Outside the transaction on purpose: a failing statement would abort it.)
    try {
      if (this.senderOldEnoughForKarma(senderCreatedAt)) {
        await this.applyKarmaBoosts(
          senderId,
          receiverId,
          outcome.receivedLast24h < RECEIVER_DAILY_KARMA_SIGNAL_CAP
        );
      }
    } catch (error) {
      this.logger.error(`Failed to apply Sync Signal karma: ${error}`);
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
  async getReceivedSignals(
    userId: string,
    limit: number = DEFAULT_RECEIVED_SIGNALS_LIMIT
  ): Promise<ReceivedSignal[]> {
    const signals = await this.prisma.syncSignal.findMany({
      where: {
        toUserId: userId,
        responded: false, // T-225: an accepted signal is a match now
        expiresAt: { gt: new Date() }, // Only non-expired
        fromUser: {
          accountStatus: 'ACTIVE',
          deletedAt: null,
          // T-075: a paused sender's pending signals are hidden (not deleted) until they resume
          profilePausedAt: null,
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
      take: limit,
    });

    // The reacted item must belong to the receiver (the caller); one batched lookup.
    const contexts = await attachOpeningItems(
      this.prisma,
      signals.map((s) => ({
        context: s.targetType
          ? {
              fromUserId: s.fromUserId,
              note: '',
              target: { type: s.targetType, id: s.targetId ?? null },
            }
          : null,
        ownerUserId: userId,
      }))
    );

    return signals.map((s, i) => {
      const item = contexts[i]?.item;
      return {
        id: s.id,
        fromUserId: s.fromUserId,
        message: s.message,
        createdAt: s.createdAt,
        senderName: s.fromUser?.profile?.displayName,
        senderPhoto: s.fromUser?.profile?.photos?.[0]?.url,
        targetType: (s.targetType as SignalTargetType | null) ?? null,
        targetId: s.targetId ?? null,
        ...(item ? { item } : {}),
      };
    });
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
    await this.assertReceiverCanAccept(receiverId);

    const signal = await this.prisma.syncSignal.findUnique({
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
    const senderId = signal.fromUserId.toLowerCase();
    if (await this.isBlockedPair(this.prisma, senderId, receiverId)) {
      throw new NotFoundException(SIGNAL_NOT_FOUND);
    }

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
    const run = () =>
      this.prisma.$transaction(async (tx) => {
        // A block filed since the first check writes nothing (same as discovery likeProfile).
        if (await this.isBlockedPair(tx, senderId, receiverId)) {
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
        // P2002 here, the retry below then finds its row, and only one request pushes.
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

    let outcome: Awaited<ReturnType<typeof run>>;
    try {
      outcome = await run();
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== 'P2002') throw error;
      // A parallel accept created the match or conversation first: run again, it now finds them.
      outcome = await run();
    }

    this.logger.log(`Sync Signal accepted: ${senderId} <-> ${receiverId}`);
    if (outcome.created) {
      // After commit, fire-and-forget: a push failure never affects the accept.
      void this.notifications
        .notifyNewMatch(user1Id, user2Id, outcome.matchId)
        .catch((error: unknown) => this.logger.warn(`Match push failed: ${String(error)}`));
    }

    const base = pickOpeningContext([
      {
        fromUserId: senderId,
        note: signal.message,
        targetType: signal.targetType,
        targetId: signal.targetId,
        createdAt: signal.createdAt,
      },
    ]);
    // The reacted item belongs to the receiver.
    const [context] = await attachOpeningItems(this.prisma, [
      { context: base, ownerUserId: receiverId },
    ]);
    return {
      success: true,
      matchId: outcome.matchId,
      conversationId: outcome.conversationId,
      ...(context ? { openingContext: { ...context, source: 'signal' as const } } : {}),
    };
  }

  /** Receiver gate: not ACTIVE / deleted -> 403, paused -> 409 PROFILE_PAUSED. */
  private async assertReceiverCanAccept(receiverId: string): Promise<void> {
    const receiver = await this.prisma.user.findUnique({
      where: { id: receiverId },
      select: { accountStatus: true, deletedAt: true, profilePausedAt: true },
    });
    if (!receiver || receiver.accountStatus !== 'ACTIVE' || receiver.deletedAt) {
      throw new ForbiddenException('Your account cannot accept Sync Signals');
    }
    if (receiver.profilePausedAt) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message: 'Your profile is paused. Resume it to accept Sync Signals.',
        code: PROFILE_PAUSED,
      });
    }
  }

  private async isBlockedPair(
    db: Pick<PrismaService, 'block'>,
    a: string,
    b: string
  ): Promise<boolean> {
    const block = await db.block.findFirst({
      where: {
        OR: [
          { blockerUserId: a, blockedUserId: b },
          { blockerUserId: b, blockedUserId: a },
        ],
      },
      select: { id: true },
    });
    return !!block;
  }

  /**
   * Get remaining signals for today
   */
  async getRemainingSignals(userId: string, isPremium: boolean): Promise<number> {
    const dayStart = await loadUserDayStart(this.prisma, userId);
    const todaySentCount = await this.getTodaySentCount(userId, this.prisma, dayStart);
    const dailyLimit = isPremium ? PREMIUM_DAILY_LIMIT : FREE_DAILY_LIMIT;
    return Math.max(0, dailyLimit - todaySentCount);
  }

  /**
   * Same gate as discovery `likeProfile`, plus sender verification.
   * Self -> 400; inactive or unverified sender -> 403;
   * missing/inactive/deleted/blocked target -> 404.
   * Returns the sender's account creation time and the target's canonical id.
   */
  private async assertCanSignal(
    senderId: string,
    requestedReceiverId: string
  ): Promise<{ senderCreatedAt: Date | null; senderTimezone: string | null; receiverId: string }> {
    if (senderId === requestedReceiverId) {
      throw new BadRequestException('You cannot send a Sync Signal to yourself');
    }

    const sender = await this.prisma.user.findUnique({
      where: { id: senderId },
      select: {
        accountStatus: true,
        deletedAt: true,
        emailVerified: true,
        phoneVerified: true,
        createdAt: true,
        profilePausedAt: true,
        timezone: true,
      },
    });

    if (!sender || sender.accountStatus !== 'ACTIVE' || sender.deletedAt) {
      throw new ForbiddenException('Your account cannot send Sync Signals');
    }
    if (!sender.emailVerified && !sender.phoneVerified) {
      throw new ForbiddenException(SIGNAL_VERIFICATION_REQUIRED_MESSAGE);
    }
    // T-075: a paused user must resume before sending anything new.
    if (sender.profilePausedAt) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message: 'Your profile is paused. Resume it to send Sync Signals.',
        code: PROFILE_PAUSED,
      });
    }

    const target = await this.prisma.user.findUnique({
      where: { id: requestedReceiverId },
      select: { id: true, accountStatus: true, deletedAt: true, profilePausedAt: true },
    });

    // Inactive accounts and blocked pairs (either direction) look the same as a
    // missing user, so a signal can never reveal a block.
    if (
      !target ||
      target.accountStatus !== 'ACTIVE' ||
      target.deletedAt ||
      target.profilePausedAt
    ) {
      throw new NotFoundException('User not found');
    }

    // The row we actually found (canonical id) must not be the sender either.
    const receiverId = target.id.toLowerCase();
    if (receiverId === senderId) {
      throw new BadRequestException('You cannot send a Sync Signal to yourself');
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

    return {
      senderCreatedAt: sender.createdAt ?? null,
      senderTimezone: sender.timezone ?? null,
      receiverId,
    };
  }

  /**
   * The liked photo or prompt must belong to the receiver. Anything else is the same 400, so the
   * response never says whether the id exists for somebody else.
   */
  private async assertTargetBelongsTo(receiverId: string, target: SignalTarget): Promise<void> {
    const where = { id: target.id, profile: { userId: receiverId } };
    const found =
      target.type === 'photo'
        ? await this.prisma.photo.findFirst({ where, select: { id: true } })
        : await this.prisma.profilePrompt.findFirst({ where, select: { id: true } });
    if (!found) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'That item cannot be used for a Sync Signal',
        code: SIGNAL_TARGET_INVALID,
      });
    }
  }

  /**
   * Per-user advisory xact locks in code-unit id order, so mutual signals never deadlock.
   */
  private async lockUsers(tx: Pick<PrismaService, '$queryRaw'>, userIds: string[]): Promise<void> {
    for (const id of [...new Set(userIds)].sort(byCodeUnit)) {
      const key = `syncsignal:${id}`;
      await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${key}))) AS advisory`;
    }
  }

  /**
   * Get count of signals sent since `dayStart` (the start of the sender's day, T-197)
   */
  private async getTodaySentCount(userId: string, db: SignalDb, dayStart: Date): Promise<number> {
    return db.syncSignal.count({
      where: {
        fromUserId: userId,
        createdAt: { gte: dayStart },
      },
    });
  }

  /** Accounts younger than MIN_SENDER_ACCOUNT_AGE_DAYS (or of unknown age) earn no karma. */
  private senderOldEnoughForKarma(createdAt: Date | null): boolean {
    if (!createdAt) return false;
    return Date.now() - new Date(createdAt).getTime() >= MIN_SENDER_ACCOUNT_AGE_DAYS * DAY_MS;
  }

  /**
   * Apply Karma boosts to sender and receiver.
   * The receiver boost is skipped once the receiver hit the daily cap.
   */
  private async applyKarmaBoosts(
    senderId: string,
    receiverId: string,
    receiverEligible: boolean
  ): Promise<void> {
    await this.boostKarma(senderId, SENDER_KARMA_BOOST);

    if (receiverEligible) {
      await this.boostKarma(receiverId, RECEIVER_KARMA_BOOST);
    }

    this.logger.log(
      `Karma applied: sender +${SENDER_KARMA_BOOST}, receiver ${
        receiverEligible ? `+${RECEIVER_KARMA_BOOST}` : 'capped (daily limit)'
      }`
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
