/**
 * GDPR export mapper: copies every exported field explicitly (no `...row` spreads), so a column
 * added to a table later can never leak into an export by accident.
 *
 * @module Identity/Gdpr
 */

import { summarizeConsent } from './gdpr-consent';
import type { ExportRows, ExportUser } from './gdpr-export-queries';

interface SentMessageRow {
  id: string;
  conversationId: string;
  content: string;
  isVoiceNote: boolean;
  isRead: boolean;
  createdAt: Date;
  expiresAt: Date | null;
  fadedAt: Date | null;
  conversation: { match: { user1Id: string; user2Id: string } };
}

export interface ExportMapperInput {
  userId: string;
  user: ExportUser;
  rows: ExportRows;
  messages: SentMessageRow[];
  messagesTruncated: boolean;
}

export function buildExportData(input: ExportMapperInput): Record<string, unknown> {
  const { userId, user, rows, messages, messagesTruncated } = input;
  const [
    sentLikes,
    receivedLikes,
    blocks,
    subscriptions,
    pauseLog,
    deviceTokens,
    notificationPreference,
    ,
    sentSignals,
    receivedSignals,
    reportsFiled,
    consentRows,
    vault,
    availabilityRows,
    datePlans,
    checkInRows,
    discoverFilters,
  ] = rows;
  const profile = user.profile;

  return {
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
}
