/**
 * GDPR Export (Art. 15 access + Art. 20 portability)
 *
 * Builds the complete personal-data export of ONE user. Every query is scoped to that user and
 * every field is copied explicitly (no `...row` spreads), so a column added to a table later can
 * never leak into an export by accident.
 *
 * What it deliberately leaves out:
 *  - secrets: password hash, token version, refresh-token hashes, social `sub`s, push tokens, the
 *    Soul ID token, selfie images (only the verification FLAGS are exported);
 *  - other people's words: messages and sync signals the user RECEIVED (only that they exist, with
 *    the sender's id), reports filed AGAINST the user. Messages the user sent carry the
 *    conversation id and the other participant's id, nothing else about them.
 *
 * @module Identity/Gdpr
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { VaultService } from '../../connection/services/vault.service';
import { findAllPaged } from '../../../common/pagination/find-all-paged';
import { summarizeConsent } from './gdpr-consent';

const BY_CREATED = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];

/** The newest messages beyond this are left out of the (synchronous) export and flagged. */
export const MESSAGE_EXPORT_LIMIT = 50_000;

/** Id prefix of the Flex Premium pause log rows in payment_webhook_events (type PREMIUM_PAUSE). */
const PAUSE_EVENT_TYPE = 'PREMIUM_PAUSE';

@Injectable()
export class GdprExportService {
  private readonly logger = new Logger(GdprExportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: VaultService
  ) {}

  async build(userId: string): Promise<Record<string, unknown>> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: {
          include: {
            photos: { orderBy: { order: 'asc' } },
            prompts: { orderBy: { order: 'asc' }, include: { prompt: true } },
          },
        },
      },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const [
      sentLikes,
      receivedLikes,
      blocks,
      subscriptions,
      pauseLog,
      deviceTokens,
      notificationPreference,
      sentMessages,
      sentSignals,
      receivedSignals,
      reportsFiled,
      consentRows,
      vault,
      availabilityRows,
      datePlans,
      checkInRows,
      discoverFilters,
    ] = await Promise.all([
      // Complete sets, read in id-cursor pages so no single query is unbounded.
      findAllPaged((page) =>
        this.prisma.like.findMany({ where: { fromUserId: userId }, orderBy: BY_CREATED, ...page })
      ),
      findAllPaged((page) =>
        // T-052 / GDPR Art. 15(4): the liker is another person's data. Never select fromUserId,
        // note or privateNote (T-190: the note is the liker's words and may identify them);
        // `id` is only the paging cursor and is dropped in the mapping below.
        this.prisma.like.findMany({
          where: { toUserId: userId },
          select: {
            id: true,
            createdAt: true,
            targetType: true,
            targetId: true,
            dismissedAt: true,
          },
          orderBy: BY_CREATED,
          ...page,
        })
      ),
      findAllPaged((page) =>
        this.prisma.block.findMany({
          where: { blockerUserId: userId },
          orderBy: BY_CREATED,
          ...page,
        })
      ),
      findAllPaged((page) =>
        this.prisma.subscription.findMany({ where: { userId }, orderBy: BY_CREATED, ...page })
      ),
      findAllPaged((page) =>
        this.prisma.paymentWebhookEvent.findMany({
          where: {
            type: PAUSE_EVENT_TYPE,
            appUserId: userId,
            id: { startsWith: `pause:${userId}:` },
          },
          orderBy: BY_CREATED,
          ...page,
        })
      ),
      findAllPaged((page) =>
        this.prisma.deviceToken.findMany({ where: { userId }, orderBy: BY_CREATED, ...page })
      ),
      this.prisma.notificationPreference.findUnique({ where: { userId } }),
      this.prisma.message.findMany({
        where: { senderId: userId },
        orderBy: { createdAt: 'desc' },
        take: MESSAGE_EXPORT_LIMIT + 1,
        select: {
          id: true,
          conversationId: true,
          content: true,
          isVoiceNote: true,
          isRead: true,
          createdAt: true,
          expiresAt: true,
          fadedAt: true,
          conversation: { select: { match: { select: { user1Id: true, user2Id: true } } } },
        },
      }),
      findAllPaged((page) =>
        this.prisma.syncSignal.findMany({
          where: { fromUserId: userId },
          orderBy: BY_CREATED,
          ...page,
        })
      ),
      findAllPaged((page) =>
        // T-056 / GDPR Art. 15(4): the sender is another person's data. Never select fromUserId
        // or message; `id` is only the paging cursor and is dropped in the mapping below.
        this.prisma.syncSignal.findMany({
          where: { toUserId: userId },
          select: {
            id: true,
            createdAt: true,
            expiresAt: true,
            isRead: true,
            readAt: true,
            responded: true,
          },
          orderBy: BY_CREATED,
          ...page,
        })
      ),
      findAllPaged((page) =>
        this.prisma.report.findMany({ where: { reporterId: userId }, orderBy: BY_CREATED, ...page })
      ),
      findAllPaged((page) =>
        this.prisma.consentRecord.findMany({ where: { userId }, orderBy: BY_CREATED, ...page })
      ),
      this.readVault(userId),
      // T-071: the user's own evenings, the plans they are part of and their own check-ins
      findAllPaged((page) =>
        this.prisma.dateAvailability.findMany({
          where: { userId },
          orderBy: BY_CREATED,
          ...page,
        })
      ),
      findAllPaged((page) =>
        this.prisma.datePlan.findMany({
          where: { conversation: { match: { OR: [{ user1Id: userId }, { user2Id: userId }] } } },
          include: {
            conversation: { select: { match: { select: { user1Id: true, user2Id: true } } } },
          },
          orderBy: BY_CREATED,
          ...page,
        })
      ),
      findAllPaged((page) =>
        this.prisma.dateCheckIn.findMany({ where: { userId }, orderBy: BY_CREATED, ...page })
      ),
      // T-217: the saved Discover filters; their dealbreakers are checked against other people
      this.prisma.discoveryFilterSettings.findUnique({ where: { userId } }),
    ]);

    const profile = user.profile;
    const messagesTruncated = sentMessages.length > MESSAGE_EXPORT_LIMIT;
    const keptMessages = sentMessages.slice(0, MESSAGE_EXPORT_LIMIT).reverse();
    const messages = await this.maskReadState(userId, user.readReceipts, keptMessages);

    const exportData = {
      exportedAt: new Date().toISOString(),
      gdprArticle: 'Art. 15 / Art. 20',
      user: {
        id: user.id,
        email: user.email,
        phoneNumber: user.phoneNumber,
        emailVerified: user.emailVerified,
        phoneVerified: user.phoneVerified,
        accountStatus: user.accountStatus,
        subscriptionTier: user.subscriptionTier,
        subscriptionExpiresAt: user.subscriptionExpires,
        // Which social sign-ins are linked (the provider's account id itself is not exported)
        linkedSignIn: { google: Boolean(user.googleSub), apple: Boolean(user.appleSub) },
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        lastLoginAt: user.lastLoginAt,
        // T-075: when the profile pause started (null = visible)
        profilePausedAt: user.profilePausedAt,
        // T-197: the device timezone the user's day is computed in
        timezone: user.timezone ?? null,
      },
      // Verification STATUS only: never the selfie image or the Soul ID token
      verification: {
        emailVerified: user.emailVerified,
        phoneVerified: user.phoneVerified,
        idVerified: user.idVerified,
        photoVerified: user.photoVerified,
        soulIdVerified: user.soulIdVerified,
      },
      profile: profile
        ? {
            displayName: profile.displayName,
            dateOfBirth: profile.dateOfBirth,
            gender: profile.gender,
            bio: profile.bio,
            datingMode: profile.datingMode,
            karmaScore: profile.karmaScore,
            // Location exactly as stored
            location: { latitude: profile.latitude, longitude: profile.longitude },
            sensoryPrimary: profile.sensoryPrimary,
            voiceNoteUrl: profile.voiceNoteUrl,
            livePhotoUrl: profile.livePhotoUrl,
            // T-114 profile details, the special-category values and their visibility flags
            heightCm: profile.heightCm,
            jobTitle: profile.jobTitle,
            homeCity: profile.homeCity,
            educationLevel: profile.educationLevel,
            exercise: profile.exercise,
            drinking: profile.drinking,
            smoking: profile.smoking,
            cannabis: profile.cannabis,
            kidsHas: profile.kidsHas,
            kidsWants: profile.kidsWants,
            starSign: profile.starSign,
            languages: profile.languages,
            interests: profile.interests,
            lookingFor: profile.lookingFor,
            favoriteInterest: profile.favoriteInterest,
            values: profile.values,
            causes: profile.causes,
            religion: profile.religion,
            religionVisible: profile.religionVisible,
            politics: profile.politics,
            politicsVisible: profile.politicsVisible,
            hiddenFields: profile.hiddenFields,
          }
        : null,
      prompts: (profile?.prompts ?? []).map((p) => ({
        prompt: p.prompt.text,
        category: p.prompt.category,
        answer: p.answer,
        order: p.order,
        voiceUrl: p.voiceUrl,
        voiceDuration: p.voiceDuration,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
      photos: (profile?.photos ?? []).map((p) => ({
        url: p.url,
        isPrimary: p.isPrimary,
        isLive: p.isLive,
        order: p.order,
        uploadedAt: p.createdAt,
      })),
      // Decrypted for the owner (the export is only ever returned to the owner)
      vault,
      discoverFilters: discoverFilters
        ? {
            filters: discoverFilters.filters,
            dealbreakers: discoverFilters.dealbreakers,
            runOut: discoverFilters.runOut,
            createdAt: discoverFilters.createdAt,
            updatedAt: discoverFilters.updatedAt,
          }
        : null,
      interactions: {
        sentLikes: sentLikes.map((l) => ({
          toUserId: l.toUserId,
          createdAt: l.createdAt,
          expiresAt: l.expiresAt,
          // T-070: the user's own words, so both notes are theirs to export.
          target: l.targetType ? { type: l.targetType, id: l.targetId } : null,
          note: l.note,
          privateNote: l.privateNote,
        })),
        // Product decision 2026-11-26: no liker identity, and T-190 drops the note: the export
        // holds only what the receiver can already see in the app for every account (a free
        // receiver never sees the note). Keeps createdAt, the T-070 target and the receiver's
        // own dismissedAt (their own action, Art. 15).
        receivedLikes: receivedLikes.map((l) => ({
          createdAt: l.createdAt,
          target: l.targetType ? { type: l.targetType, id: l.targetId } : null,
          dismissedAt: l.dismissedAt,
        })),
        blockedUsers: blocks.map((b) => ({
          blockedUserId: b.blockedUserId,
          reason: b.reason,
          createdAt: b.createdAt,
        })),
      },
      messages: {
        // Only messages the user SENT
        sent: messages.map((m) => ({
          id: m.id,
          conversationId: m.conversationId,
          otherParticipantId:
            m.conversation.match.user1Id === userId
              ? m.conversation.match.user2Id
              : m.conversation.match.user1Id,
          content: m.content,
          isVoiceNote: m.isVoiceNote,
          isRead: m.isRead,
          sentAt: m.createdAt,
          expiresAt: m.expiresAt,
          fadedAt: m.fadedAt,
        })),
        truncated: messagesTruncated,
      },
      syncSignals: {
        sent: sentSignals.map((s) => ({
          toUserId: s.toUserId,
          message: s.message,
          sentAt: s.createdAt,
          expiresAt: s.expiresAt,
          isRead: s.isRead,
          readAt: s.readAt,
          responded: s.responded,
        })),
        // The sender's text is not the user's own data: only that a signal arrived
        received: receivedSignals.map((s) => ({
          receivedAt: s.createdAt,
          expiresAt: s.expiresAt,
          isRead: s.isRead,
          readAt: s.readAt,
          responded: s.responded,
        })),
      },
      // Reports the user FILED (reports against the user are not exported)
      reports: reportsFiled.map((r) => ({
        reportedUserId: r.reportedId,
        reason: r.reason,
        description: r.description,
        status: r.status,
        filedAt: r.createdAt,
      })),
      subscriptions: subscriptions.map((s) => ({
        tier: s.tier,
        status: s.status,
        store: s.store,
        productId: s.productId,
        storeTransactionId: s.storeTransactionId,
        environment: s.environment,
        startDate: s.startDate,
        endDate: s.endDate,
        totalDays: s.totalDays,
        remainingDays: s.remainingDays,
        isFrozen: s.isFrozen,
        frozenAt: s.frozenAt,
        freezeCount: s.freezeCount,
        autoRenewalEnabled: s.autoRenewalEnabled,
        amount: s.amount === null ? null : s.amount.toString(),
        currency: s.currency,
        recordedAt: s.createdAt,
      })),
      // Flex Premium pause log (`pause:<userId>:<n>` rows)
      premiumPauses: pauseLog.map((row) => ({
        sequence: Number(row.id.slice(row.id.lastIndexOf(':') + 1)),
        pausedAt: row.createdAt,
      })),
      // T-121 / T-140: the user's own read-receipts setting (messages.sent[].isRead follows it)
      settings: { readReceipts: user.readReceipts },
      notifications: {
        // No stored row means the defaults: every type on.
        preferences: {
          newMatch: notificationPreference?.newMatch ?? true,
          newMessage: notificationPreference?.newMessage ?? true,
        },
        // Platform and registration date only: the push token itself is a credential
        devices: deviceTokens.map((d) => ({
          platform: d.platform,
          registeredAt: d.createdAt,
        })),
      },
      // T-071: only the user's own evenings and check-ins; plans are shared with the other person
      datePlanner: {
        availability: availabilityRows.map((a) => ({
          conversationId: a.conversationId,
          date: a.date,
          recordedAt: a.createdAt,
        })),
        plans: datePlans.map((p) => ({
          id: p.id,
          conversationId: p.conversationId,
          otherParticipantId:
            p.conversation.match.user1Id === userId
              ? p.conversation.match.user2Id
              : p.conversation.match.user1Id,
          proposedByMe: p.proposerId === userId,
          date: p.date,
          time: p.time,
          place: p.place,
          note: p.note,
          state: p.state,
          cancelReasonKey: p.cancelReasonKey,
          cancelledByMe: p.cancelledBy === null ? null : p.cancelledBy === userId,
          createdAt: p.createdAt,
        })),
        checkIns: checkInRows.map((c) => ({
          planId: c.planId,
          at: c.at,
          sent: c.sentAt !== null,
          recordedAt: c.createdAt,
        })),
      },
      consent: {
        current: summarizeConsent(consentRows),
        history: consentRows.map((c) => ({
          type: c.type,
          granted: c.granted,
          version: c.version,
          recordedAt: c.createdAt,
        })),
      },
    };

    this.logger.log(`User data exported for ${userId}`);
    return exportData;
  }

  /**
   * T-140: `isRead` is the reader's own state, and the chat API shows the sender a receipt only
   * when BOTH people have read receipts on (T-121 D4). The export masks it the same way, so it
   * never tells the sender more than the app does. One batched lookup of the peers, none when
   * nothing needs it (the user's own setting is off, or no sent message is read).
   */
  private async maskReadState<
    M extends { isRead: boolean; conversation: { match: { user1Id: string; user2Id: string } } },
  >(userId: string, ownReceiptsOn: boolean, rows: M[]): Promise<M[]> {
    const peerOf = (m: M) =>
      m.conversation.match.user1Id === userId
        ? m.conversation.match.user2Id
        : m.conversation.match.user1Id;
    if (!ownReceiptsOn) return rows.map((m) => ({ ...m, isRead: false }));
    if (!rows.some((m) => m.isRead)) return rows;

    const peerIds = [...new Set(rows.filter((m) => m.isRead).map(peerOf))];
    const off = await this.prisma.user.findMany({
      where: { id: { in: peerIds }, readReceipts: false },
      select: { id: true },
    });
    const peersOff = new Set(off.map((u) => u.id));
    return rows.map((m) => (m.isRead && peersOff.has(peerOf(m)) ? { ...m, isRead: false } : m));
  }

  /**
   * The owner's decrypted Vault. An unreadable vault (rotated-away key, corruption) must not make
   * the whole export fail: it is reported as unreadable and logged by the Vault service.
   */
  private async readVault(userId: string): Promise<Record<string, unknown> | null> {
    try {
      const vault = await this.vault.getVault(userId);
      if (!vault) return null;
      return {
        dealbreakers: vault.dealbreakers,
        migratedToFiltersAt: vault.migratedToFiltersAt,
        createdAt: vault.createdAt,
        updatedAt: vault.updatedAt,
      };
    } catch {
      this.logger.error(`Vault of user ${userId} could not be decrypted for the export`);
      return { readable: false };
    }
  }
}
