/**
 * NotificationsService - unit tests
 *
 * Sending rules (preferences, blocks, account status, batching, dead tokens,
 * receipts), the match / message triggers, and "never throws".
 */

import {
  NotificationsService,
  RECEIPT_CHECK_DELAY_MS,
  RECEIPT_CLAIM_LEASE_MS,
  RECEIPT_MAX_AGE_MS,
  RECEIPT_POLL_INTERVAL_MS,
} from './notifications.service';
import { NotificationType } from '../notification-content';
import { DelayedQueueService } from '../../../common/redis/delayed-queue.service';
import { RedisService } from '../../../common/redis/redis.service';
import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from '../../../common/redis/testing/mock-redis';

import { asPromise } from '../../../common/async/as-promise';
const TOKEN_A = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';
const TOKEN_B = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]';
const TOKEN_C = 'ExponentPushToken[cccccccccccccccccccccc]';

const prisma = {
  deviceToken: { findMany: jest.fn(), deleteMany: jest.fn() },
  user: { findUnique: jest.fn() },
  block: { findFirst: jest.fn() },
  profile: { findUnique: jest.fn() },
  conversation: { findUnique: jest.fn() },
};
const settings = { getPreferences: jest.fn() };
const expo = {
  chunkPushNotifications: jest.fn(),
  sendPushNotificationsAsync: jest.fn(),
  chunkPushNotificationReceiptIds: jest.fn(),
  getPushNotificationReceiptsAsync: jest.fn(),
};

const flush = () => new Promise((resolve) => setImmediate(resolve));
const tokens = (...list: string[]) => list.map((token) => ({ token }));
const okTicket = (id: string) => ({ status: 'ok', id });
const errorTicket = (error: string) => ({
  status: 'error',
  message: `boom ${error}`,
  details: { error },
});

describe('NotificationsService', () => {
  let service: NotificationsService;
  let redis: RedisService;
  const buildService = (redisService: RedisService) =>
    new NotificationsService(
      prisma as any,
      settings as any,
      expo as any,
      new DelayedQueueService(redisService)
    );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.deviceToken.findMany.mockResolvedValue(tokens(TOKEN_A));
    prisma.deviceToken.deleteMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({ accountStatus: 'ACTIVE', deletedAt: null });
    prisma.block.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue({ displayName: 'Anna Maria Jansen' });
    settings.getPreferences.mockResolvedValue({ newMatch: true, newMessage: true });
    expo.chunkPushNotifications.mockImplementation((messages: unknown[]) => [messages]);
    expo.sendPushNotificationsAsync.mockImplementation((messages: unknown[]) =>
      asPromise(() => messages.map((_, i) => okTicket(`receipt-${i}`)))
    );
    expo.chunkPushNotificationReceiptIds.mockImplementation((ids: string[]) => [ids]);
    expo.getPushNotificationReceiptsAsync.mockResolvedValue({});
    redis = createMockRedisService();
    service = buildService(redis);
  });

  afterEach(() => {
    service.onModuleDestroy();
    jest.useRealTimers();
  });

  describe('send: content', () => {
    it('pushes "New message from <first name>" and never the message text', async () => {
      await service.send('u1', NotificationType.NEW_MESSAGE, {
        otherUserId: 'u2',
        conversationId: 'c1',
      });

      expect(expo.sendPushNotificationsAsync).toHaveBeenCalledTimes(1);
      const [messages] = expo.sendPushNotificationsAsync.mock.calls[0];
      expect(messages).toHaveLength(1);
      expect(messages[0]).toMatchObject({
        to: TOKEN_A,
        body: 'New message from Anna',
        sound: 'default',
        priority: 'high',
        data: {
          type: 'NEW_MESSAGE',
          conversationId: 'c1',
          otherUserId: 'u2',
          otherUserName: 'Anna',
        },
      });
      expect(JSON.stringify(messages[0])).not.toMatch(/Maria|Jansen/);
    });

    it('pushes a new-match notification with the match id', async () => {
      await service.send('u1', NotificationType.NEW_MATCH, { otherUserId: 'u2', matchId: 'm1' });

      const [messages] = expo.sendPushNotificationsAsync.mock.calls[0];
      expect(messages[0]).toMatchObject({
        body: 'New match: Anna',
        data: { type: 'NEW_MATCH', matchId: 'm1', otherUserId: 'u2' },
      });
    });

    it('T-071: a date check-in says only "How is your date going?", with no name, place or other id', async () => {
      settings.getPreferences.mockResolvedValue({ newMatch: false, newMessage: false });

      await service.send('u1', NotificationType.DATE_CHECK_IN, {
        otherUserId: 'u2',
        conversationId: 'c1',
        planId: 'p1',
      });

      // The user asked for it themselves: the message switch does not silence it
      expect(expo.sendPushNotificationsAsync).toHaveBeenCalledTimes(1);
      const [messages] = expo.sendPushNotificationsAsync.mock.calls[0];
      expect(messages[0]).toMatchObject({
        body: 'How is your date going? Tap to check in.',
        data: { type: 'DATE_CHECK_IN', conversationId: 'c1', planId: 'p1' },
      });
      const text = JSON.stringify(messages[0]);
      expect(text).not.toMatch(/Anna|u2|otherUser/);
    });

    it('T-071: a date check-in is still never sent between a blocked pair', async () => {
      prisma.block.findFirst.mockResolvedValue({ id: 'b1' });

      await service.send('u1', NotificationType.DATE_CHECK_IN, { otherUserId: 'u2' });

      expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it('falls back to a neutral name when the sender has no profile', async () => {
      prisma.profile.findUnique.mockResolvedValue(null);

      await service.send('u1', NotificationType.NEW_MESSAGE, { otherUserId: 'u2' });

      const [messages] = expo.sendPushNotificationsAsync.mock.calls[0];
      expect(messages[0].body).toBe('New message from Someone');
    });

    it('sends to every device of the user in one batch', async () => {
      prisma.deviceToken.findMany.mockResolvedValue(tokens(TOKEN_A, TOKEN_B));

      await service.send('u1', NotificationType.NEW_MATCH, { otherUserId: 'u2' });

      const [messages] = expo.sendPushNotificationsAsync.mock.calls[0];
      expect(messages.map((m: { to: string }) => m.to)).toEqual([TOKEN_A, TOKEN_B]);
    });
  });

  describe('send: bounded device lookup', () => {
    it('reads at most 20 devices of the user, most recently seen first', async () => {
      prisma.deviceToken.findMany.mockResolvedValue(tokens(TOKEN_A));

      await service.send('u1', NotificationType.NEW_MATCH, { otherUserId: 'u2' });

      expect(prisma.deviceToken.findMany).toHaveBeenCalledWith({
        where: { userId: 'u1' },
        select: { token: true },
        orderBy: { lastSeenAt: 'desc' },
        take: 20,
      });
    });
  });

  describe('send: rules', () => {
    it('does nothing when the user has no device token', async () => {
      prisma.deviceToken.findMany.mockResolvedValue([]);

      await service.send('u1', NotificationType.NEW_MATCH, { otherUserId: 'u2' });

      expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it.each(['SUSPENDED', 'BANNED', 'DELETED'])(
      'never sends to a %s account',
      async (accountStatus) => {
        prisma.user.findUnique.mockResolvedValue({ accountStatus, deletedAt: null });

        await service.send('u1', NotificationType.NEW_MESSAGE, { otherUserId: 'u2' });

        expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();
      }
    );

    it('never sends to a soft-deleted user even if still ACTIVE', async () => {
      prisma.user.findUnique.mockResolvedValue({ accountStatus: 'ACTIVE', deletedAt: new Date() });

      await service.send('u1', NotificationType.NEW_MESSAGE, { otherUserId: 'u2' });

      expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it('never sends to a missing user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await service.send('u1', NotificationType.NEW_MESSAGE, { otherUserId: 'u2' });

      expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it('never sends between a blocked pair (checks both directions)', async () => {
      prisma.block.findFirst.mockResolvedValue({ id: 'b1' });

      await service.send('u1', NotificationType.NEW_MESSAGE, { otherUserId: 'u2' });

      expect(prisma.block.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [
            { blockerUserId: 'u1', blockedUserId: 'u2' },
            { blockerUserId: 'u2', blockedUserId: 'u1' },
          ],
        },
        select: { id: true },
      });
      expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it('respects a disabled preference for that type only', async () => {
      settings.getPreferences.mockResolvedValue({ newMatch: false, newMessage: true });

      await service.send('u1', NotificationType.NEW_MATCH, { otherUserId: 'u2' });
      expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();

      await service.send('u1', NotificationType.NEW_MESSAGE, { otherUserId: 'u2' });
      expect(expo.sendPushNotificationsAsync).toHaveBeenCalledTimes(1);
    });

    it('drops malformed tokens from the database and does not send to them', async () => {
      prisma.deviceToken.findMany.mockResolvedValue(tokens('not-a-token', TOKEN_A));

      await service.send('u1', NotificationType.NEW_MATCH, { otherUserId: 'u2' });

      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { token: { in: ['not-a-token'] } },
      });
      const [messages] = expo.sendPushNotificationsAsync.mock.calls[0];
      expect(messages.map((m: { to: string }) => m.to)).toEqual([TOKEN_A]);
    });
  });

  describe('send: batching, tickets and dead tokens', () => {
    it('sends each SDK chunk separately', async () => {
      prisma.deviceToken.findMany.mockResolvedValue(tokens(TOKEN_A, TOKEN_B, TOKEN_C));
      expo.chunkPushNotifications.mockImplementation((m: unknown[]) => [m.slice(0, 2), m.slice(2)]);

      await service.send('u1', NotificationType.NEW_MATCH, { otherUserId: 'u2' });

      expect(expo.sendPushNotificationsAsync).toHaveBeenCalledTimes(2);
      expect(expo.sendPushNotificationsAsync.mock.calls[0][0]).toHaveLength(2);
      expect(expo.sendPushNotificationsAsync.mock.calls[1][0]).toHaveLength(1);
    });

    it('a failing chunk does not stop the next one and never throws', async () => {
      prisma.deviceToken.findMany.mockResolvedValue(tokens(TOKEN_A, TOKEN_B));
      expo.chunkPushNotifications.mockImplementation((m: unknown[]) => [[m[0]], [m[1]]]);
      expo.sendPushNotificationsAsync
        .mockRejectedValueOnce(new Error('network'))
        .mockResolvedValueOnce([okTicket('r2')]);

      await expect(
        service.send('u1', NotificationType.NEW_MATCH, { otherUserId: 'u2' })
      ).resolves.toBeUndefined();

      expect(expo.sendPushNotificationsAsync).toHaveBeenCalledTimes(2);
    });

    it('deletes a token whose ticket says DeviceNotRegistered', async () => {
      prisma.deviceToken.findMany.mockResolvedValue(tokens(TOKEN_A, TOKEN_B));
      expo.sendPushNotificationsAsync.mockResolvedValue([
        errorTicket('DeviceNotRegistered'),
        okTicket('r2'),
      ]);

      await service.send('u1', NotificationType.NEW_MATCH, { otherUserId: 'u2' });

      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { token: { in: [TOKEN_A] } },
      });
    });

    it('keeps the token on other ticket errors', async () => {
      expo.sendPushNotificationsAsync.mockResolvedValue([errorTicket('MessageRateExceeded')]);

      await service.send('u1', NotificationType.NEW_MATCH, { otherUserId: 'u2' });

      expect(prisma.deviceToken.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('receipts', () => {
    it('deletes tokens whose receipt says DeviceNotRegistered', async () => {
      expo.getPushNotificationReceiptsAsync.mockResolvedValue({
        r1: { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
        r2: { status: 'ok' },
      });

      await service.checkReceipts(
        new Map([
          ['r1', TOKEN_A],
          ['r2', TOKEN_B],
        ])
      );

      expect(expo.getPushNotificationReceiptsAsync).toHaveBeenCalledWith(['r1', 'r2']);
      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { token: { in: [TOKEN_A] } },
      });
    });

    it('keeps the token on other receipt errors and when the lookup fails', async () => {
      expo.getPushNotificationReceiptsAsync.mockResolvedValueOnce({
        r1: { status: 'error', message: 'big', details: { error: 'MessageTooBig' } },
      });
      await service.checkReceipts(new Map([['r1', TOKEN_A]]));

      expo.getPushNotificationReceiptsAsync.mockRejectedValueOnce(new Error('expo down'));
      await expect(service.checkReceipts(new Map([['r1', TOKEN_A]]))).resolves.toEqual([]);

      expect(prisma.deviceToken.deleteMany).not.toHaveBeenCalled();
    });

    it('returns the ids whose lookup went through, so failed chunks can be retried', async () => {
      expo.chunkPushNotificationReceiptIds.mockImplementation(() => [['r1'], ['r2']]);
      expo.getPushNotificationReceiptsAsync
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce(new Error('expo down'));

      await expect(
        service.checkReceipts(
          new Map([
            ['r1', TOKEN_A],
            ['r2', TOKEN_B],
          ])
        )
      ).resolves.toEqual(['r1']);
    });

    it('checks the chunks together, keeps their order and removes dead tokens once', async () => {
      expo.chunkPushNotificationReceiptIds.mockImplementation(() => [['r1'], ['r2']]);
      let releaseFirst!: () => void;
      const first = new Promise<Record<string, unknown>>((resolve) => {
        releaseFirst = () =>
          resolve({
            r1: { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
          });
      });
      expo.getPushNotificationReceiptsAsync.mockReturnValueOnce(first).mockResolvedValueOnce({
        r2: { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
      });

      const run = service.checkReceipts(
        new Map([
          ['r1', TOKEN_A],
          ['r2', TOKEN_B],
        ])
      );
      await new Promise((done) => setImmediate(done));
      // The second chunk did not wait for the (still pending) first one.
      expect(expo.getPushNotificationReceiptsAsync).toHaveBeenCalledTimes(2);
      releaseFirst();

      // Results follow chunk order, not completion order.
      await expect(run).resolves.toEqual(['r1', 'r2']);
      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledTimes(1);
      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { token: { in: [TOKEN_A, TOKEN_B] } },
      });
    });

    it('still cleans up dead tokens of a chunk when another chunk fails', async () => {
      expo.chunkPushNotificationReceiptIds.mockImplementation(() => [['r1'], ['r2']]);
      expo.getPushNotificationReceiptsAsync
        .mockRejectedValueOnce(new Error('expo down'))
        .mockResolvedValueOnce({
          r2: { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
        });

      await expect(
        service.checkReceipts(
          new Map([
            ['r1', TOKEN_A],
            ['r2', TOKEN_B],
          ])
        )
      ).resolves.toEqual(['r2']);
      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { token: { in: [TOKEN_B] } },
      });
    });

    describe('persisted receipt queue (survives restarts, one instance per entry)', () => {
      const sendOne = (svc: NotificationsService = service) =>
        svc.send('u1', NotificationType.NEW_MATCH, { otherUserId: 'u2' });
      const deadReceipt = {
        r1: { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
      };

      beforeEach(() => {
        jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
        jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
        expo.sendPushNotificationsAsync.mockResolvedValue([okTicket('r1')]);
        expo.getPushNotificationReceiptsAsync.mockResolvedValue(deadReceipt);
      });

      it('checks receipts of a send only once the 15-minute delay has passed', async () => {
        await sendOne();

        jest.advanceTimersByTime(RECEIPT_CHECK_DELAY_MS - 1);
        await expect(service.processDueReceipts()).resolves.toBe(0);
        expect(expo.getPushNotificationReceiptsAsync).not.toHaveBeenCalled();

        jest.advanceTimersByTime(1);
        await expect(service.processDueReceipts()).resolves.toBe(1);

        expect(expo.getPushNotificationReceiptsAsync).toHaveBeenCalledWith(['r1']);
        expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
          where: { token: { in: [TOKEN_A] } },
        });
      });

      it('a restart inside the window does not lose the check: a NEW service on the same Redis processes it', async () => {
        await sendOne();
        service.onModuleDestroy();
        const afterRestart = buildService(redis);

        jest.advanceTimersByTime(RECEIPT_CHECK_DELAY_MS);
        await afterRestart.processDueReceipts();

        expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
          where: { token: { in: [TOKEN_A] } },
        });
      });

      it('with two instances an entry is checked by exactly one of them, once', async () => {
        const other = buildService(connectSecondInstance(redis));
        await sendOne();
        jest.advanceTimersByTime(RECEIPT_CHECK_DELAY_MS);

        const [fromA, fromB] = await Promise.all([
          service.processDueReceipts(),
          other.processDueReceipts(),
        ]);

        expect(fromA + fromB).toBe(1);
        expect(expo.getPushNotificationReceiptsAsync).toHaveBeenCalledTimes(1);
        // and it is gone for good
        jest.advanceTimersByTime(10 * RECEIPT_CLAIM_LEASE_MS);
        await service.processDueReceipts();
        await other.processDueReceipts();
        expect(expo.getPushNotificationReceiptsAsync).toHaveBeenCalledTimes(1);
      });

      it('an entry scheduled by one instance is processed by the other', async () => {
        const other = buildService(connectSecondInstance(redis));
        await sendOne(other);
        jest.advanceTimersByTime(RECEIPT_CHECK_DELAY_MS);

        await service.processDueReceipts();

        expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
          where: { token: { in: [TOKEN_A] } },
        });
      });

      it('a failed Expo lookup keeps the entry: it comes back after the claim lease and is retried', async () => {
        await sendOne();
        jest.advanceTimersByTime(RECEIPT_CHECK_DELAY_MS);
        expo.getPushNotificationReceiptsAsync.mockRejectedValueOnce(new Error('expo down'));

        await expect(service.processDueReceipts()).resolves.toBe(0);
        expect(prisma.deviceToken.deleteMany).not.toHaveBeenCalled();

        jest.advanceTimersByTime(RECEIPT_CLAIM_LEASE_MS - 1);
        await expect(service.processDueReceipts()).resolves.toBe(0); // still leased
        jest.advanceTimersByTime(1);
        await expect(service.processDueReceipts()).resolves.toBe(1);
        expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
          where: { token: { in: [TOKEN_A] } },
        });
      });

      it('drops an entry older than Expo keeps receipts instead of retrying it forever', async () => {
        await sendOne();
        jest.advanceTimersByTime(RECEIPT_MAX_AGE_MS + 1);

        await expect(service.processDueReceipts()).resolves.toBe(1);

        expect(expo.getPushNotificationReceiptsAsync).not.toHaveBeenCalled();
        await expect(service.processDueReceipts()).resolves.toBe(0);
      });

      it('the queue never holds the raw push token: only a hash and the owner', async () => {
        await sendOne();

        const stored = await redis.getClient().zrange('queue:push-receipts', 0, -1);

        expect(stored).toHaveLength(1);
        expect(stored[0]).not.toContain(TOKEN_A);
        expect(stored[0]).not.toContain('PushToken');
        expect(JSON.parse(stored[0]!)).toEqual({
          id: 'r1',
          u: 'u1',
          h: expect.stringMatching(/^[0-9a-f]{32}$/),
          at: Date.now(),
        });
      });

      it('looks the token up by owner when due; a token that no longer exists finishes the entry', async () => {
        await sendOne();
        jest.advanceTimersByTime(RECEIPT_CHECK_DELAY_MS);
        prisma.deviceToken.findMany.mockResolvedValue(tokens(TOKEN_B)); // TOKEN_A was removed meanwhile

        await expect(service.processDueReceipts()).resolves.toBe(1);

        expect(prisma.deviceToken.findMany).toHaveBeenLastCalledWith({
          where: { userId: { in: ['u1'] } },
          select: { token: true },
        });
        expect(expo.getPushNotificationReceiptsAsync).not.toHaveBeenCalled();
        expect(prisma.deviceToken.deleteMany).not.toHaveBeenCalled();
      });

      it('a failing token lookup keeps the entry for the next attempt', async () => {
        await sendOne();
        jest.advanceTimersByTime(RECEIPT_CHECK_DELAY_MS);
        prisma.deviceToken.findMany.mockRejectedValueOnce(new Error('db down'));
        jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);

        await expect(service.processDueReceipts()).resolves.toBe(0);

        jest.advanceTimersByTime(RECEIPT_CLAIM_LEASE_MS);
        await expect(service.processDueReceipts()).resolves.toBe(1);
        expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
          where: { token: { in: [TOKEN_A] } },
        });
      });

      it('drops a malformed entry', async () => {
        const queue = new DelayedQueueService(redis);
        await queue.schedule('push-receipts', 'not json', Date.now());
        await queue.schedule('push-receipts', JSON.stringify({ id: 1 }), Date.now());

        await expect(service.processDueReceipts()).resolves.toBe(2);

        expect(expo.getPushNotificationReceiptsAsync).not.toHaveBeenCalled();
      });

      it('never throws when the queue is unavailable', async () => {
        jest.spyOn((service as any).queue, 'claimDue').mockRejectedValue(new Error('redis down'));
        jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);

        await expect(service.processDueReceipts()).resolves.toBe(0);
      });

      it('a send is not broken when scheduling the check fails', async () => {
        jest.spyOn((service as any).queue, 'schedule').mockRejectedValue(new Error('redis down'));
        jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);

        await expect(sendOne()).resolves.toBeUndefined();
        expect(expo.sendPushNotificationsAsync).toHaveBeenCalled();
      });

      it('works on a single instance without Redis (in-process queue)', async () => {
        const local = buildService(createDisconnectedRedisService());
        await sendOne(local);
        jest.advanceTimersByTime(RECEIPT_CHECK_DELAY_MS);

        await expect(local.processDueReceipts()).resolves.toBe(1);

        expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
          where: { token: { in: [TOKEN_A] } },
        });
      });

      it('onModuleInit polls for due receipts every minute; onModuleDestroy stops it', async () => {
        await sendOne();
        service.onModuleInit();

        // poll one minute at a time, as the real timer does (each poll finishes before the next)
        for (
          let elapsed = 0;
          elapsed < RECEIPT_CHECK_DELAY_MS;
          elapsed += RECEIPT_POLL_INTERVAL_MS
        ) {
          jest.advanceTimersByTime(RECEIPT_POLL_INTERVAL_MS);
          await flush();
        }

        expect(expo.getPushNotificationReceiptsAsync).toHaveBeenCalledTimes(1);
        expect(expo.getPushNotificationReceiptsAsync).toHaveBeenCalledWith(['r1']);

        // after destroy no further polling happens
        expo.getPushNotificationReceiptsAsync.mockClear();
        service.onModuleDestroy();
        await sendOne();
        for (
          let elapsed = 0;
          elapsed < RECEIPT_CHECK_DELAY_MS + RECEIPT_POLL_INTERVAL_MS;
          elapsed += RECEIPT_POLL_INTERVAL_MS
        ) {
          jest.advanceTimersByTime(RECEIPT_POLL_INTERVAL_MS);
          await flush();
        }
        expect(expo.getPushNotificationReceiptsAsync).not.toHaveBeenCalled();
      });
    });
  });

  describe('send: failures never propagate', () => {
    it.each([
      ['token lookup', () => prisma.deviceToken.findMany.mockRejectedValue(new Error('db'))],
      ['user lookup', () => prisma.user.findUnique.mockRejectedValue(new Error('db'))],
      ['block lookup', () => prisma.block.findFirst.mockRejectedValue(new Error('db'))],
      ['preferences', () => settings.getPreferences.mockRejectedValue(new Error('db'))],
      [
        'Expo chunking',
        () =>
          expo.chunkPushNotifications.mockImplementation(() => {
            throw new Error('sdk');
          }),
      ],
    ])('swallows a failing %s', async (_name, arrange) => {
      arrange();

      await expect(
        service.send('u1', NotificationType.NEW_MESSAGE, { otherUserId: 'u2' })
      ).resolves.toBeUndefined();
    });
  });

  describe('notifyNewMatch', () => {
    it('notifies both users, each about the other', async () => {
      prisma.deviceToken.findMany
        .mockResolvedValueOnce(tokens(TOKEN_A))
        .mockResolvedValueOnce(tokens(TOKEN_B));

      await service.notifyNewMatch('u1', 'u2', 'm1');

      expect(expo.sendPushNotificationsAsync).toHaveBeenCalledTimes(2);
      expect(prisma.deviceToken.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u1' } })
      );
      expect(prisma.deviceToken.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u2' } })
      );
      const allData = expo.sendPushNotificationsAsync.mock.calls.map(
        ([messages]) => messages[0].data
      );
      expect(allData).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: 'NEW_MATCH', matchId: 'm1', otherUserId: 'u2' }),
          expect.objectContaining({ type: 'NEW_MATCH', matchId: 'm1', otherUserId: 'u1' }),
        ])
      );
    });

    it('never throws', async () => {
      prisma.deviceToken.findMany.mockRejectedValue(new Error('db'));

      await expect(service.notifyNewMatch('u1', 'u2', 'm1')).resolves.toBeUndefined();
    });
  });

  describe('notifyDatePlan (T-074)', () => {
    const conversation = (status = 'ACTIVE') => ({
      match: { user1Id: 'u1', user2Id: 'u2', status },
    });
    const event = (over: Record<string, unknown> = {}) => ({
      conversationId: 'c1',
      planId: 'p1',
      kind: 'proposed' as const,
      actorId: 'u1',
      presentUserIds: [] as string[],
      ...over,
    });
    const pushed = () => expo.sendPushNotificationsAsync.mock.calls;

    beforeEach(() => {
      prisma.conversation.findUnique.mockResolvedValue(conversation());
    });

    it('AC6: pushes the other participant, never the actor, with no name or other-user id', async () => {
      await service.notifyDatePlan(event());

      expect(prisma.deviceToken.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.deviceToken.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u2' } })
      );
      const [messages] = pushed()[0];
      expect(messages[0]).toMatchObject({
        title: 'BeSync',
        body: 'You have a new date proposal. Open the chat to answer.',
        data: { type: 'DATE_PLAN', kind: 'proposed', conversationId: 'c1', planId: 'p1' },
      });
      expect(Object.keys(messages[0].data).sort()).toEqual([
        'conversationId',
        'kind',
        'planId',
        'type',
      ]);
      expect(JSON.stringify(messages[0])).not.toMatch(/Anna|Maria|Jansen|u1|u2/);
    });

    it('sends nothing for a DATE_PLAN without a kind (and does not throw)', async () => {
      await expect(
        service.send('u2', NotificationType.DATE_PLAN, { otherUserId: 'u1', planId: 'p1' })
      ).resolves.toBeUndefined();
      expect(pushed()).toHaveLength(0);
    });

    it('AC6: the other direction (actor is user2) reaches user1', async () => {
      await service.notifyDatePlan(event({ actorId: 'u2', kind: 'accepted' }));

      expect(prisma.deviceToken.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u1' } })
      );
      expect(pushed()[0][0][0].body).toBe('Your date is confirmed.');
    });

    it('AC7: no push when the recipient is watching the conversation', async () => {
      await service.notifyDatePlan(event({ presentUserIds: ['u1', 'u2'] }));
      expect(pushed()).toHaveLength(0);
    });

    it('AC7: pushes when only the actor is watching', async () => {
      await service.notifyDatePlan(event({ presentUserIds: ['u1'] }));
      expect(pushed()).toHaveLength(1);
    });

    it('AC8: no push when newMessage is off (newMatch alone does not matter)', async () => {
      settings.getPreferences.mockResolvedValue({ newMatch: true, newMessage: false });
      await service.notifyDatePlan(event());
      expect(pushed()).toHaveLength(0);
    });

    it('AC8: no push for a blocked pair, either direction (block lookup covers both)', async () => {
      prisma.block.findFirst.mockResolvedValue({ id: 'b1' });
      await service.notifyDatePlan(event());
      expect(prisma.block.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [
            { blockerUserId: 'u2', blockedUserId: 'u1' },
            { blockerUserId: 'u1', blockedUserId: 'u2' },
          ],
        },
        select: { id: true },
      });
      expect(pushed()).toHaveLength(0);
    });

    it.each([
      ['SUSPENDED', { accountStatus: 'SUSPENDED', deletedAt: null }],
      ['BANNED', { accountStatus: 'BANNED', deletedAt: null }],
      ['deleted', { accountStatus: 'ACTIVE', deletedAt: new Date() }],
    ])('AC8: no push to a %s recipient', async (_name, user) => {
      prisma.user.findUnique.mockResolvedValue(user);
      await service.notifyDatePlan(event());
      expect(pushed()).toHaveLength(0);
    });

    it.each([
      ['an unknown conversation', null],
      ['a match that is no longer ACTIVE', conversation('UNMATCHED')],
    ])('AC8: no push for %s', async (_name, value) => {
      prisma.conversation.findUnique.mockResolvedValue(value);
      await service.notifyDatePlan(event());
      expect(pushed()).toHaveLength(0);
    });

    it('does not push when the actor is not a participant', async () => {
      await service.notifyDatePlan(event({ actorId: 'u9' }));
      expect(pushed()).toHaveLength(0);
    });

    it.each([
      [
        'a conversation lookup',
        () => prisma.conversation.findUnique.mockRejectedValue(new Error('db')),
      ],
      ['a token lookup', () => prisma.deviceToken.findMany.mockRejectedValue(new Error('db'))],
      ['a user lookup', () => prisma.user.findUnique.mockRejectedValue(new Error('db'))],
      ['Expo', () => expo.sendPushNotificationsAsync.mockRejectedValue(new Error('expo down'))],
    ])('AC10: swallows a failing %s', async (_name, arrange) => {
      arrange();
      await expect(service.notifyDatePlan(event())).resolves.toBeUndefined();
    });
  });

  describe('notifyConversationClosed (T-200)', () => {
    const conversation = (status = 'UNMATCHED') => ({
      match: { user1Id: 'u1', user2Id: 'u2', status },
    });
    const event = (over: Record<string, unknown> = {}) => ({
      conversationId: 'c1',
      closedBy: 'u1',
      presentUserIds: [] as string[],
      ...over,
    });
    const pushed = () => expo.sendPushNotificationsAsync.mock.calls;

    beforeEach(() => {
      prisma.conversation.findUnique.mockResolvedValue(conversation());
    });

    it('pushes the other participant with a fixed text and no name or other-user id', async () => {
      await service.notifyConversationClosed(event());

      expect(prisma.deviceToken.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u2' } })
      );
      const [messages] = pushed()[0];
      expect(messages[0]).toMatchObject({
        title: 'BeSync',
        body: 'A chat was closed with a kind goodbye. Tap to read it.',
        data: { type: 'CONVERSATION_CLOSED', conversationId: 'c1' },
      });
      expect(Object.keys(messages[0].data).sort()).toEqual(['conversationId', 'type']);
    });

    it('the other direction (closed by user2) reaches user1', async () => {
      await service.notifyConversationClosed(event({ closedBy: 'u2' }));
      expect(prisma.deviceToken.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u1' } })
      );
    });

    it('no push when the recipient is watching the conversation', async () => {
      await service.notifyConversationClosed(event({ presentUserIds: ['u1', 'u2'] }));
      expect(pushed()).toHaveLength(0);
    });

    it('pushes when only the closing person is watching', async () => {
      await service.notifyConversationClosed(event({ presentUserIds: ['u1'] }));
      expect(pushed()).toHaveLength(1);
    });

    it.each([
      ['a match that is still ACTIVE', conversation('ACTIVE')],
      ['an unknown conversation', null],
    ])('no push for %s', async (_name, value) => {
      prisma.conversation.findUnique.mockResolvedValue(value);
      await service.notifyConversationClosed(event());
      expect(pushed()).toHaveLength(0);
    });

    it('no push when closedBy is not a participant', async () => {
      await service.notifyConversationClosed(event({ closedBy: 'u9' }));
      expect(pushed()).toHaveLength(0);
    });

    it('no push when newMessage is off', async () => {
      settings.getPreferences.mockResolvedValue({ newMatch: true, newMessage: false });
      await service.notifyConversationClosed(event());
      expect(pushed()).toHaveLength(0);
    });

    it('no push for a blocked pair', async () => {
      prisma.block.findFirst.mockResolvedValue({ id: 'b1' });
      await service.notifyConversationClosed(event());
      expect(pushed()).toHaveLength(0);
    });

    it('swallows a database error', async () => {
      prisma.conversation.findUnique.mockRejectedValue(new Error('db'));
      await expect(service.notifyConversationClosed(event())).resolves.toBeUndefined();
    });
  });

  describe('notifyNewMessage', () => {
    const conversation = (status = 'ACTIVE') => ({
      match: { user1Id: 'u1', user2Id: 'u2', status },
    });

    it('pushes the recipient when they are not in the conversation room', async () => {
      prisma.conversation.findUnique.mockResolvedValue(conversation());

      await service.notifyNewMessage({
        conversationId: 'c1',
        senderId: 'u1',
        presentUserIds: ['u1'],
      });

      expect(prisma.deviceToken.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u2' } })
      );
      const [messages] = expo.sendPushNotificationsAsync.mock.calls[0];
      expect(messages[0].data).toMatchObject({
        type: 'NEW_MESSAGE',
        conversationId: 'c1',
        otherUserId: 'u1',
      });
    });

    it('resolves the recipient when the sender is user2', async () => {
      prisma.conversation.findUnique.mockResolvedValue(conversation());

      await service.notifyNewMessage({ conversationId: 'c1', senderId: 'u2', presentUserIds: [] });

      expect(prisma.deviceToken.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u1' } })
      );
    });

    it('does not push when the recipient is joined to the room', async () => {
      prisma.conversation.findUnique.mockResolvedValue(conversation());

      await service.notifyNewMessage({
        conversationId: 'c1',
        senderId: 'u1',
        presentUserIds: ['u1', 'u2'],
      });

      expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it.each([
      ['an unknown conversation', null],
      ['a non-ACTIVE match', conversation('BLOCKED')],
    ])('does not push for %s', async (_name, value) => {
      prisma.conversation.findUnique.mockResolvedValue(value);

      await service.notifyNewMessage({ conversationId: 'c1', senderId: 'u1', presentUserIds: [] });

      expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it('does not push when the sender is not a participant', async () => {
      prisma.conversation.findUnique.mockResolvedValue(conversation());

      await service.notifyNewMessage({ conversationId: 'c1', senderId: 'u9', presentUserIds: [] });

      expect(expo.sendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it('never throws', async () => {
      prisma.conversation.findUnique.mockRejectedValue(new Error('db'));

      await expect(
        service.notifyNewMessage({ conversationId: 'c1', senderId: 'u1', presentUserIds: [] })
      ).resolves.toBeUndefined();
    });
  });
});
