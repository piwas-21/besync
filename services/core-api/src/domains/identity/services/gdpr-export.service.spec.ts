/**
 * GDPR export - what is in it, what is deliberately not.
 */

import { NotFoundException } from '@nestjs/common';
import { GdprExportService, MESSAGE_EXPORT_LIMIT } from './gdpr-export.service';

const USER_ID = 'user-123';
const OTHER_ID = 'user-456';

const created = new Date('2026-01-01T10:00:00Z');
const later = new Date('2026-02-01T10:00:00Z');

function baseUser(overrides: Record<string, unknown> = {}) {
  return {
    id: USER_ID,
    email: 'test@besync.app',
    phoneNumber: '+31612345678',
    // secrets that must never reach the export
    passwordHash: '$2b$12$SECRETHASHSECRETHASHSECRETHASH',
    tokenVersion: 7,
    googleSub: 'google-sub-SECRET',
    appleSub: null,
    soulIdToken: 'soul-token-SECRET',
    emailVerified: true,
    phoneVerified: false,
    idVerified: false,
    photoVerified: true,
    soulIdVerified: false,
    accountStatus: 'ACTIVE',
    readReceipts: true,
    subscriptionTier: 'FREE',
    subscriptionExpires: null,
    createdAt: created,
    updatedAt: later,
    lastLoginAt: later,
    profile: {
      id: 'profile-1',
      userId: USER_ID,
      displayName: 'Test User',
      dateOfBirth: new Date('1995-06-15'),
      gender: 'MALE',
      bio: 'Hello world',
      datingMode: 'OPEN_TO_EITHER',
      karmaScore: 5,
      latitude: 52.37,
      longitude: 4.89,
      sensoryPrimary: false,
      voiceNoteUrl: null,
      livePhotoUrl: null,
      routineHash: 'hash',
      photos: [
        {
          id: 'ph1',
          url: 'https://cdn/photos/a.jpg',
          isPrimary: true,
          isLive: false,
          order: 0,
          createdAt: created,
        },
      ],
      prompts: [
        {
          answer: 'Sunday walks',
          order: 0,
          voiceUrl: null,
          voiceDuration: null,
          createdAt: created,
          updatedAt: later,
          prompt: { text: 'My perfect Sunday', category: 'LIGHT_FUN' },
        },
      ],
    },
    ...overrides,
  };
}

function createPrisma() {
  return {
    user: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    like: { findMany: jest.fn().mockResolvedValue([]) },
    block: { findMany: jest.fn().mockResolvedValue([]) },
    subscription: { findMany: jest.fn().mockResolvedValue([]) },
    paymentWebhookEvent: { findMany: jest.fn().mockResolvedValue([]) },
    deviceToken: { findMany: jest.fn().mockResolvedValue([]) },
    notificationPreference: { findUnique: jest.fn().mockResolvedValue(null) },
    message: { findMany: jest.fn().mockResolvedValue([]) },
    syncSignal: { findMany: jest.fn().mockResolvedValue([]) },
    report: { findMany: jest.fn().mockResolvedValue([]) },
    consentRecord: { findMany: jest.fn().mockResolvedValue([]) },
    dateAvailability: { findMany: jest.fn().mockResolvedValue([]) },
    datePlan: { findMany: jest.fn().mockResolvedValue([]) },
    dateCheckIn: { findMany: jest.fn().mockResolvedValue([]) },
    discoveryFilterSettings: { findUnique: jest.fn().mockResolvedValue(null) },
  };
}

describe('GdprExportService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  const vault = { getVault: jest.fn() };
  let service: GdprExportService;

  const build = async () => (await service.build(USER_ID)) as any;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma = createPrisma();
    prisma.user.findUnique.mockResolvedValue(baseUser());
    vault.getVault.mockResolvedValue(null);
    service = new GdprExportService(prisma as never, vault as never);
  });

  it('throws NotFoundException for an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.build('nonexistent')).rejects.toThrow(NotFoundException);
  });

  describe('saved Discover filters (T-217)', () => {
    it('exports the filters, dealbreakers and run-out switch with their dates', async () => {
      prisma.discoveryFilterSettings.findUnique.mockResolvedValue({
        userId: USER_ID,
        filters: { smoking: ['NEVER'] },
        dealbreakers: ['smoking'],
        runOut: true,
        createdAt: created,
        updatedAt: later,
      });
      const result = await build();
      expect(prisma.discoveryFilterSettings.findUnique).toHaveBeenCalledWith({
        where: { userId: USER_ID },
      });
      expect(result.discoverFilters).toEqual({
        filters: { smoking: ['NEVER'] },
        dealbreakers: ['smoking'],
        runOut: true,
        createdAt: created,
        updatedAt: later,
      });
    });

    it('is null when nothing is saved', async () => {
      expect((await build()).discoverFilters).toBeNull();
    });
  });

  describe('base structure (unchanged contract)', () => {
    it('has the Art. 15/20 header, user, profile, interactions and photos', async () => {
      const result = await build();

      expect(result).toHaveProperty('exportedAt');
      expect(result.gdprArticle).toBe('Art. 15 / Art. 20');
      expect(result.user).toMatchObject({
        id: USER_ID,
        email: 'test@besync.app',
        accountStatus: 'ACTIVE',
      });
      expect(result.profile).toMatchObject({ displayName: 'Test User', bio: 'Hello world' });
      expect(result.interactions).toEqual({ sentLikes: [], receivedLikes: [], blockedUsers: [] });
      expect(result.photos).toEqual([
        {
          url: 'https://cdn/photos/a.jpg',
          isPrimary: true,
          isLive: false,
          order: 0,
          uploadedAt: created,
        },
      ]);
    });

    it('handles a user without a profile', async () => {
      prisma.user.findUnique.mockResolvedValue(baseUser({ profile: null }));

      const result = await build();

      expect(result.profile).toBeNull();
      expect(result.photos).toEqual([]);
      expect(result.prompts).toEqual([]);
    });

    it('includes sent and received likes and blocks', async () => {
      prisma.like.findMany
        .mockResolvedValueOnce([
          { fromUserId: USER_ID, toUserId: OTHER_ID, createdAt: created, expiresAt: later },
        ])
        .mockResolvedValueOnce([
          {
            id: 'like-r1',
            createdAt: created,
            targetType: 'prompt',
            targetId: 'prompt-1',
            note: 'Same taste in books',
            dismissedAt: null,
          },
          {
            id: 'like-r2',
            createdAt: later,
            targetType: null,
            targetId: null,
            note: null,
            dismissedAt: later,
          },
        ]);
      prisma.block.findMany.mockResolvedValue([
        { blockerUserId: USER_ID, blockedUserId: 'user-bad', reason: 'rude', createdAt: created },
      ]);

      const result = await build();

      expect(result.interactions.sentLikes).toHaveLength(1);
      expect(result.interactions.receivedLikes).toEqual([
        {
          createdAt: created,
          target: { type: 'prompt', id: 'prompt-1' },
          dismissedAt: null,
        },
        { createdAt: later, target: null, dismissedAt: later },
      ]);
      // T-190: the liker's note never reaches the receiver's export, even when the row has one
      expect(JSON.stringify(result.interactions.receivedLikes)).not.toContain('note');
      expect(JSON.stringify(result.interactions.receivedLikes)).not.toContain('Same taste');
      expect(JSON.stringify(result.interactions.receivedLikes)).not.toContain('fromUserId');
      expect(JSON.stringify(result.interactions.receivedLikes)).not.toContain('privateNote');
      const receivedQuery = prisma.like.findMany.mock.calls
        .map(([q]) => q)
        .find((q) => q.where.toUserId);
      expect(receivedQuery.select).toEqual({
        id: true,
        createdAt: true,
        targetType: true,
        targetId: true,
        dismissedAt: true,
      });
      expect(receivedQuery.select).not.toHaveProperty('note');
      expect(receivedQuery.select).not.toHaveProperty('privateNote');
      expect(receivedQuery.select).not.toHaveProperty('fromUserId');
      expect(result.interactions.blockedUsers).toEqual([
        { blockedUserId: 'user-bad', reason: 'rude', createdAt: created },
      ]);
    });
  });

  describe('paged reads (T-030)', () => {
    it("exports the sender's own note and private note on sent likes", async () => {
      prisma.like.findMany
        .mockResolvedValueOnce([
          {
            fromUserId: USER_ID,
            toUserId: OTHER_ID,
            createdAt: created,
            expiresAt: later,
            targetType: 'photo',
            targetId: 'photo-1',
            note: 'Great smile',
            privateNote: 'remind me: ask about Lisbon',
          },
        ])
        .mockResolvedValueOnce([]);

      const result = await build();

      expect(result.interactions.sentLikes).toEqual([
        {
          toUserId: OTHER_ID,
          createdAt: created,
          expiresAt: later,
          target: { type: 'photo', id: 'photo-1' },
          note: 'Great smile',
          privateNote: 'remind me: ask about Lisbon',
        },
      ]);
    });

    it('reads likes in id-cursor pages and still exports every row', async () => {
      const page = (from: number, n: number) =>
        Array.from({ length: n }, (_, i) => ({
          id: `like-${from + i}`,
          fromUserId: USER_ID,
          toUserId: OTHER_ID,
          createdAt: created,
          expiresAt: later,
        }));
      prisma.like.findMany
        .mockResolvedValueOnce(page(0, 1000)) // sent, full page
        .mockResolvedValueOnce([]) // received
        .mockResolvedValueOnce(page(1000, 5)); // sent, last page

      const result = await build();

      expect(result.interactions.sentLikes).toHaveLength(1005);
      const sentCalls = prisma.like.findMany.mock.calls.filter(([q]) => q.where.fromUserId);
      expect(sentCalls[0][0]).toMatchObject({ take: 1000 });
      expect(sentCalls[1][0]).toMatchObject({ take: 1000, cursor: { id: 'like-999' }, skip: 1 });
      expect(sentCalls[1][0].orderBy).toEqual([{ createdAt: 'asc' }, { id: 'asc' }]);
    });
  });

  describe('messages the user sent', () => {
    const message = (overrides: Record<string, unknown> = {}) => ({
      id: 'm1',
      conversationId: 'c1',
      content: 'Hello you',
      isVoiceNote: false,
      isRead: true,
      createdAt: created,
      expiresAt: later,
      fadedAt: null,
      conversation: { match: { user1Id: USER_ID, user2Id: OTHER_ID } },
      ...overrides,
    });

    it('exports content and timestamps with the conversation id and ONLY the other participant id', async () => {
      prisma.message.findMany.mockResolvedValue([message()]);

      const result = await build();

      expect(prisma.message.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { senderId: USER_ID } })
      );
      expect(result.messages.sent).toEqual([
        {
          id: 'm1',
          conversationId: 'c1',
          otherParticipantId: OTHER_ID,
          content: 'Hello you',
          isVoiceNote: false,
          isRead: true,
          sentAt: created,
          expiresAt: later,
          fadedAt: null,
        },
      ]);
      expect(result.messages.truncated).toBe(false);
    });

    it('finds the other participant whichever side of the match the user is on', async () => {
      prisma.message.findMany.mockResolvedValue([
        message({ conversation: { match: { user1Id: OTHER_ID, user2Id: USER_ID } } }),
      ]);

      const result = await build();

      expect(result.messages.sent[0].otherParticipantId).toBe(OTHER_ID);
    });

    it("never selects other people's messages (the query is filtered by sender)", async () => {
      await build();

      const query = prisma.message.findMany.mock.calls[0][0];
      expect(query.where).toEqual({ senderId: USER_ID });
      expect(query.select).not.toHaveProperty('sender');
    });

    it('returns them oldest first and flags a cut-off when there are more than the limit', async () => {
      const rows = Array.from({ length: MESSAGE_EXPORT_LIMIT + 1 }, (_, i) =>
        message({
          id: `m${MESSAGE_EXPORT_LIMIT - i}`,
          createdAt: new Date(created.getTime() + (MESSAGE_EXPORT_LIMIT - i)),
        })
      ); // newest first, as queried
      prisma.message.findMany.mockResolvedValue(rows);

      const result = await build();

      expect(result.messages.truncated).toBe(true);
      expect(result.messages.sent).toHaveLength(MESSAGE_EXPORT_LIMIT);
      expect(result.messages.sent[0].id).toBe('m1'); // oldest of the kept ones first
      expect(result.messages.sent.at(-1).id).toBe(`m${MESSAGE_EXPORT_LIMIT}`);
    });
  });

  describe('read receipts (T-140)', () => {
    const sent = (id: string, isRead: boolean, peer = OTHER_ID) => ({
      id,
      conversationId: 'c1',
      content: 'Hi',
      isVoiceNote: false,
      isRead,
      createdAt: created,
      expiresAt: later,
      fadedAt: null,
      conversation: { match: { user1Id: USER_ID, user2Id: peer } },
    });
    type Sent = { id: string; isRead: boolean };
    const sentOf = (result: { messages: { sent: Sent[] } }) => result.messages.sent;
    const isReadOf = (result: { messages: { sent: Sent[] } }) =>
      sentOf(result).map((m) => m.isRead);

    it('keeps the real value when both people have receipts on (one batched lookup)', async () => {
      prisma.message.findMany.mockResolvedValue([sent('m1', true), sent('m2', false)]);

      const result = await build();

      expect(isReadOf(result).sort()).toEqual([false, true]);
      expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: { id: { in: [OTHER_ID] }, readReceipts: false },
        select: { id: true },
      });
    });

    it('masks isRead when the sender (the exporting user) has receipts off', async () => {
      prisma.user.findUnique.mockResolvedValue(baseUser({ readReceipts: false }));
      prisma.message.findMany.mockResolvedValue([sent('m1', true)]);

      const result = await build();

      expect(isReadOf(result)).toEqual([false]);
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });

    it('masks isRead only for conversations whose other side has receipts off', async () => {
      prisma.message.findMany.mockResolvedValue([
        sent('m1', true, OTHER_ID),
        sent('m2', true, 'user-789'),
      ]);
      prisma.user.findMany.mockResolvedValue([{ id: OTHER_ID }]);

      const result = await build();

      const byId = Object.fromEntries(sentOf(result).map((m) => [m.id, m.isRead]));
      expect(byId).toEqual({ m1: false, m2: true });
      expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
    });

    it('does no lookup when no sent message is read', async () => {
      prisma.message.findMany.mockResolvedValue([sent('m1', false)]);

      await build();

      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });

    it("exports the user's own readReceipts setting", async () => {
      expect((await build()).settings).toEqual({ readReceipts: true });

      prisma.user.findUnique.mockResolvedValue(baseUser({ readReceipts: false }));
      expect((await build()).settings).toEqual({ readReceipts: false });
    });
  });

  describe('sync signals', () => {
    it('exports the text of signals the user SENT, and only metadata of the ones RECEIVED', async () => {
      prisma.syncSignal.findMany
        .mockResolvedValueOnce([
          {
            fromUserId: USER_ID,
            toUserId: OTHER_ID,
            message: 'I love your hiking photos',
            createdAt: created,
            expiresAt: later,
            isRead: true,
            readAt: later,
            responded: false,
          },
        ])
        .mockResolvedValueOnce([
          {
            id: 'sig-r1',
            createdAt: created,
            expiresAt: later,
            isRead: false,
            readAt: null,
            responded: false,
          },
        ]);

      const result = await build();

      const signalQueries = prisma.syncSignal.findMany.mock.calls.map(([q]) => q);
      const sentQuery = signalQueries.find((q) => q.where.fromUserId);
      const receivedQuery = signalQueries.find((q) => q.where.toUserId);
      expect(sentQuery.where).toEqual({ fromUserId: USER_ID });
      expect(receivedQuery.where).toEqual({ toUserId: USER_ID });
      expect(result.syncSignals.sent[0]).toMatchObject({
        toUserId: OTHER_ID,
        message: 'I love your hiking photos',
      });
      expect(result.syncSignals.received).toEqual([
        {
          receivedAt: created,
          expiresAt: later,
          isRead: false,
          readAt: null,
          responded: false,
        },
      ]);
      expect(JSON.stringify(result.syncSignals.received)).not.toContain('fromUserId');
      expect(JSON.stringify(result.syncSignals.received)).not.toContain('sig-r1');
      expect(result.syncSignals.received).toHaveLength(1);
      expect(receivedQuery.select).toEqual({
        id: true,
        createdAt: true,
        expiresAt: true,
        isRead: true,
        readAt: true,
        responded: true,
      });
    });
  });

  describe('reports', () => {
    it('exports reports the user FILED, never reports against the user', async () => {
      prisma.report.findMany.mockResolvedValue([
        {
          reporterId: USER_ID,
          reportedId: OTHER_ID,
          reason: 'SPAM',
          description: 'sent me spam',
          status: 'PENDING',
          reviewedBy: 'admin-secret',
          createdAt: created,
        },
      ]);

      const result = await build();

      expect(prisma.report.findMany.mock.calls[0][0].where).toEqual({ reporterId: USER_ID });
      expect(result.reports).toEqual([
        {
          reportedUserId: OTHER_ID,
          reason: 'SPAM',
          description: 'sent me spam',
          status: 'PENDING',
          filedAt: created,
        },
      ]);
      expect(JSON.stringify(result)).not.toContain('admin-secret');
    });
  });

  describe('prompts, vault, location, verification', () => {
    it('exports prompt questions and answers', async () => {
      const result = await build();

      expect(result.prompts).toEqual([
        {
          prompt: 'My perfect Sunday',
          category: 'LIGHT_FUN',
          answer: 'Sunday walks',
          order: 0,
          voiceUrl: null,
          voiceDuration: null,
          createdAt: created,
          updatedAt: later,
        },
      ]);
    });

    it('exports the vault DECRYPTED (read through the vault service for this user)', async () => {
      vault.getVault.mockResolvedValue({
        id: 'v1',
        userId: USER_ID,
        dealbreakers: { smoking: 'never' },
        migratedToFiltersAt: later,
        createdAt: created,
        updatedAt: later,
      });

      const result = await build();

      expect(vault.getVault).toHaveBeenCalledWith(USER_ID);
      // T-222: the retained Vault stays in the export, with the moment it was copied into the filters
      expect(result.vault).toEqual({
        dealbreakers: { smoking: 'never' },
        migratedToFiltersAt: later,
        createdAt: created,
        updatedAt: later,
      });
      expect(JSON.stringify(result)).not.toContain('dealbreakersEncrypted');
    });

    it('exports null when there is no vault', async () => {
      expect((await build()).vault).toBeNull();
    });

    it('does not fail the whole export when the vault cannot be decrypted', async () => {
      vault.getVault.mockRejectedValue(new Error('Vault data could not be read'));

      const result = await build();

      expect(result.vault).toEqual({ readable: false });
      expect(result.user.id).toBe(USER_ID);
    });

    it('exports every profile detail incl. the special-category values and visibility flags (T-114)', async () => {
      const details = {
        heightCm: 181,
        jobTitle: 'Chef',
        homeCity: 'Utrecht',
        educationLevel: 'BACHELORS',
        exercise: 'ACTIVE',
        drinking: 'SOCIALLY',
        smoking: 'NEVER',
        kidsHas: 'NONE',
        kidsWants: 'OPEN',
        starSign: 'LEO',
        languages: ['nl', 'en'],
        interests: ['hiking'],
        lookingFor: ['kindness'],
        religion: 'AGNOSTIC',
        religionVisible: true,
        politics: 'CENTRE',
        politicsVisible: false,
      };
      const base = baseUser();
      prisma.user.findUnique.mockResolvedValue({
        ...base,
        profile: { ...base.profile, ...details },
      });

      expect((await build()).profile).toMatchObject(details);
    });

    it('exports the location as stored', async () => {
      expect((await build()).profile.location).toEqual({ latitude: 52.37, longitude: 4.89 });
    });

    it('exports verification status flags only', async () => {
      const result = await build();

      expect(result.verification).toEqual({
        emailVerified: true,
        phoneVerified: false,
        idVerified: false,
        photoVerified: true,
        soulIdVerified: false,
      });
    });
  });

  describe('subscriptions and pause log', () => {
    it('includes subscription rows', async () => {
      prisma.subscription.findMany.mockResolvedValue([
        {
          tier: 'MONTHLY',
          status: 'ACTIVE',
          store: 'APP_STORE',
          productId: 'premium_1m',
          storeTransactionId: 'tx-1',
          environment: 'PRODUCTION',
          startDate: created,
          endDate: later,
          totalDays: 30,
          remainingDays: 30,
          isFrozen: false,
          frozenAt: null,
          freezeCount: 0,
          autoRenewalEnabled: false,
          amount: { toString: () => '4.99' },
          currency: 'EUR',
          createdAt: created,
        },
      ]);

      const result = await build();

      expect(prisma.subscription.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: USER_ID } })
      );
      expect(result.subscriptions[0]).toMatchObject({
        tier: 'MONTHLY',
        amount: '4.99',
        storeTransactionId: 'tx-1',
      });
      expect(result.subscriptions[0]).not.toHaveProperty('userId');
    });

    it('includes the pause log rows (pause:<userId>:<n>, type PREMIUM_PAUSE) of THIS user', async () => {
      prisma.paymentWebhookEvent.findMany.mockResolvedValue([
        { id: `pause:${USER_ID}:1`, type: 'PREMIUM_PAUSE', appUserId: USER_ID, createdAt: created },
        { id: `pause:${USER_ID}:2`, type: 'PREMIUM_PAUSE', appUserId: USER_ID, createdAt: later },
      ]);

      const result = await build();

      expect(prisma.paymentWebhookEvent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            type: 'PREMIUM_PAUSE',
            appUserId: USER_ID,
            id: { startsWith: `pause:${USER_ID}:` },
          },
        })
      );
      expect(result.premiumPauses).toEqual([
        { sequence: 1, pausedAt: created },
        { sequence: 2, pausedAt: later },
      ]);
    });
  });

  describe('notifications and devices', () => {
    it('exports device platform and registration date only, NOT the push token', async () => {
      prisma.deviceToken.findMany.mockResolvedValue([
        {
          id: 'd1',
          userId: USER_ID,
          token: 'ExponentPushToken[SECRET]',
          platform: 'ios',
          createdAt: created,
          lastSeenAt: later,
        },
      ]);
      prisma.notificationPreference.findUnique.mockResolvedValue({
        userId: USER_ID,
        newMatch: true,
        newMessage: false,
      });

      const result = await build();

      expect(result.notifications.preferences).toEqual({ newMatch: true, newMessage: false });
      expect(result.notifications.devices).toEqual([{ platform: 'ios', registeredAt: created }]);
      expect(JSON.stringify(result)).not.toContain('ExponentPushToken');
    });

    it('exports default preferences (all on) when none are stored', async () => {
      const result = await build();

      expect(result.notifications).toEqual({
        preferences: { newMatch: true, newMessage: true },
        devices: [],
      });
    });
  });

  describe('consent', () => {
    it('includes the full consent history and the current state', async () => {
      prisma.consentRecord.findMany.mockResolvedValue([
        { type: 'DATA_PROCESSING', granted: true, version: '2026-01', createdAt: created },
        { type: 'DATA_PROCESSING', granted: false, version: '2026-06', createdAt: later },
      ]);

      const result = await build();

      expect(prisma.consentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: USER_ID } })
      );
      expect(result.consent.history).toEqual([
        { type: 'DATA_PROCESSING', granted: true, version: '2026-01', recordedAt: created },
        { type: 'DATA_PROCESSING', granted: false, version: '2026-06', recordedAt: later },
      ]);
      expect(result.consent.current.dataProcessing).toEqual({
        granted: false,
        version: '2026-06',
        recordedAt: later,
      });
      expect(result.consent.current.privacyPolicy).toBeNull();
    });

    it('includes the special-category consents (grant and withdrawal) in history and state (T-114)', async () => {
      prisma.consentRecord.findMany.mockResolvedValue([
        { type: 'SENSITIVE_RELIGION', granted: true, version: '2026-11', createdAt: created },
        { type: 'SENSITIVE_RELIGION', granted: false, version: '2026-11', createdAt: later },
        { type: 'SENSITIVE_POLITICS', granted: true, version: '2026-11', createdAt: later },
      ]);

      const result = await build();

      expect(result.consent.history.map((h: { type: string }) => h.type)).toEqual([
        'SENSITIVE_RELIGION',
        'SENSITIVE_RELIGION',
        'SENSITIVE_POLITICS',
      ]);
      expect(result.consent.current.sensitiveReligion).toMatchObject({ granted: false });
      expect(result.consent.current.sensitivePolitics).toMatchObject({ granted: true });
    });
  });

  describe('secrets never leave', () => {
    it('contains no password hash, token version, social sub, push token or Soul ID token', async () => {
      prisma.deviceToken.findMany.mockResolvedValue([
        {
          token: 'ExponentPushToken[abc]',
          platform: 'android',
          createdAt: created,
          lastSeenAt: later,
        },
      ]);

      const json = JSON.stringify(await build());

      expect(json).not.toMatch(/passwordHash|\$2b\$12\$|SECRETHASH/);
      expect(json).not.toMatch(/tokenVersion|"tv"/);
      expect(json).not.toMatch(/refreshToken|tokenHash/i);
      expect(json).not.toContain('google-sub-SECRET');
      expect(json).not.toContain('soul-token-SECRET');
      expect(json).not.toContain('ExponentPushToken');
    });

    it('exports profilePausedAt (T-075)', async () => {
      const pausedAt = new Date('2026-11-29T10:00:00Z');
      prisma.user.findUnique.mockResolvedValue({ ...baseUser(), profilePausedAt: pausedAt });
      expect((await build()).user.profilePausedAt).toEqual(pausedAt);

      prisma.user.findUnique.mockResolvedValue({ ...baseUser(), profilePausedAt: null });
      expect((await build()).user.profilePausedAt).toBeNull();
    });

    it('says which social sign-ins are linked without exposing the provider ids', async () => {
      const result = await build();

      expect(result.user.linkedSignIn).toEqual({ google: true, apple: false });
    });
  });

  describe('date planner (T-071)', () => {
    it('exports own evenings, plans the user is part of and only their own check-ins', async () => {
      const day = new Date('2026-12-05T00:00:00Z');
      prisma.dateAvailability.findMany.mockResolvedValue([
        { id: 'a1', conversationId: 'conv-1', userId: USER_ID, date: day, createdAt: created },
      ]);
      prisma.datePlan.findMany.mockResolvedValue([
        {
          id: 'plan-1',
          conversationId: 'conv-1',
          proposerId: OTHER_ID,
          date: day,
          time: '19:30',
          startsAt: day,
          place: 'Cafe Zuid',
          note: null,
          state: 'CANCELLED',
          cancelReasonKey: 'reschedule',
          cancelledBy: USER_ID,
          createdAt: created,
          updatedAt: later,
          conversation: { match: { user1Id: USER_ID, user2Id: OTHER_ID } },
        },
      ]);
      prisma.dateCheckIn.findMany.mockResolvedValue([
        {
          id: 'c1',
          planId: 'plan-1',
          userId: USER_ID,
          at: later,
          sentAt: later,
          createdAt: created,
        },
      ]);

      const result = await build();

      expect(result.datePlanner.availability).toEqual([
        { conversationId: 'conv-1', date: day, recordedAt: created },
      ]);
      expect(result.datePlanner.plans).toEqual([
        {
          id: 'plan-1',
          conversationId: 'conv-1',
          otherParticipantId: OTHER_ID,
          proposedByMe: false,
          date: day,
          time: '19:30',
          place: 'Cafe Zuid',
          note: null,
          state: 'CANCELLED',
          cancelReasonKey: 'reschedule',
          cancelledByMe: true,
          createdAt: created,
        },
      ]);
      expect(result.datePlanner.checkIns).toEqual([
        { planId: 'plan-1', at: later, sent: true, recordedAt: created },
      ]);
      // Scoped to the requesting user
      expect(prisma.dateAvailability.findMany.mock.calls[0][0].where).toEqual({ userId: USER_ID });
      expect(prisma.dateCheckIn.findMany.mock.calls[0][0].where).toEqual({ userId: USER_ID });
      expect(prisma.datePlan.findMany.mock.calls[0][0].where).toEqual({
        conversation: { match: { OR: [{ user1Id: USER_ID }, { user2Id: USER_ID }] } },
      });
    });

    it('is empty arrays for a user who never planned a date', async () => {
      const result = await build();
      expect(result.datePlanner).toEqual({ availability: [], plans: [], checkIns: [] });
    });
  });

  // Exception (T-140): maskReadState reads peers' readReceipts flag only, to mask isRead.
  it('only ever queries the requesting user (no cross-user reads)', async () => {
    await build();

    expect(prisma.user.findUnique.mock.calls[0][0].where).toEqual({ id: USER_ID });
    expect(prisma.deviceToken.findMany.mock.calls[0][0].where).toEqual({ userId: USER_ID });
    expect(prisma.notificationPreference.findUnique.mock.calls[0][0].where).toEqual({
      userId: USER_ID,
    });
    expect(prisma.consentRecord.findMany.mock.calls[0][0].where).toEqual({ userId: USER_ID });
  });
});
