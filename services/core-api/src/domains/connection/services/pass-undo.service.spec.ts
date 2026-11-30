/**
 * PassUndoService - Unit Tests (T-120)
 *
 * Uses the real RecordStoreService (in-memory fallback, no Redis) so "one step" and the atomic
 * consume are exercised for real; only Prisma is mocked.
 */

import { NotFoundException } from '@nestjs/common';
import { PassUndoService } from './pass-undo.service';
import { activeLikeWhere } from './like-exclusion';
import { startOfUserDay } from '../../../common/time/user-day';
import { RecordStoreService } from '../../../common/redis/record-store.service';

const ME = '11111111-1111-4111-8111-111111111111';
const ALICE = '22222222-2222-4222-8222-222222222222';
const BOB = '33333333-3333-4333-8333-333333333333';

const aliceRow = {
  userId: ALICE,
  displayName: 'Alice',
  dateOfBirth: new Date('1997-03-20'),
  gender: 'FEMALE',
  bio: 'Love hiking',
  datingMode: 'OPEN_TO_EITHER',
  karmaScore: 1200,
  gentlemanBadge: false,
  ladyBadge: true,
  badges: [],
  latitude: 52.37,
  longitude: 4.89,
  photos: [{ id: 'p1', url: 'https://example.com/a.jpg', isPrimary: true, order: 0 }],
  user: { id: ALICE, subscriptionTier: 'FREE', soulIdVerified: false },
};

const prisma = {
  profile: { findFirst: jest.fn(), findUnique: jest.fn() },
  user: { findUnique: jest.fn() },
  block: { findFirst: jest.fn() },
  report: { findFirst: jest.fn() },
  like: { findFirst: jest.fn() },
  match: { findFirst: jest.fn() },
};

describe('PassUndoService', () => {
  let service: PassUndoService;

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.profile.findFirst.mockResolvedValue(aliceRow);
    prisma.profile.findUnique.mockResolvedValue({ latitude: 52.0, longitude: 5.0 });
    prisma.user.findUnique.mockResolvedValue({ timezone: null });
    for (const model of [prisma.block, prisma.report, prisma.like, prisma.match]) {
      model.findFirst.mockResolvedValue(null);
    }
    const redis = { isConnected: () => false } as never;
    service = new PassUndoService(prisma as never, new RecordStoreService(redis));
  });

  const code = async (promise: Promise<unknown>) => {
    const error = await promise.then(
      () => undefined,
      (e: unknown) => e
    );
    expect(error).toBeInstanceOf(NotFoundException);
    return ((error as NotFoundException).getResponse() as { code: string }).code;
  };

  it('returns the passed profile in the feed shape, without coordinates', async () => {
    await service.record(ME, ALICE);

    const { profile } = await service.undo(ME);

    expect(profile).toMatchObject({
      id: ALICE,
      displayName: 'Alice',
      gender: 'FEMALE',
      bio: 'Love hiking',
      datingMode: 'OPEN_TO_EITHER',
      karmaScore: 1200,
      badges: ['lady'],
      details: {},
      photos: [{ id: 'p1', url: 'https://example.com/a.jpg', isPrimary: true, order: 0 }],
    });
    expect(typeof profile.age).toBe('number');
    expect(typeof profile.distanceKm).toBe('number');
    expect(profile).not.toHaveProperty('latitude');
    expect(profile).not.toHaveProperty('longitude');
    expect(JSON.stringify(profile)).not.toContain('52.37');
  });

  it('uses the same allow-listed select as the feed', async () => {
    await service.record(ME, ALICE);
    await service.undo(ME);

    const query = prisma.profile.findFirst.mock.calls[0][0];
    expect(query.where.user).toEqual({
      accountStatus: 'ACTIVE',
      deletedAt: null,
      profilePausedAt: null,
    });
    expect(Object.keys(query.select)).toEqual(
      expect.arrayContaining(['userId', 'displayName', 'photos', 'user', 'latitude'])
    );
    expect(query.select).not.toHaveProperty('email');
  });

  it('is one step: a second undo finds nothing (NOTHING_TO_UNDO)', async () => {
    await service.record(ME, ALICE);
    await service.undo(ME);

    expect(await code(service.undo(ME))).toBe('NOTHING_TO_UNDO');
  });

  it('answers NOTHING_TO_UNDO when nothing was passed', async () => {
    expect(await code(service.undo(ME))).toBe('NOTHING_TO_UNDO');
  });

  it('keeps only the latest pass (a new pass overwrites the step)', async () => {
    await service.record(ME, ALICE);
    await service.record(ME, BOB);

    await service.undo(ME);

    expect(prisma.profile.findFirst.mock.calls[0][0].where.userId).toBe(BOB);
    expect(await code(service.undo(ME))).toBe('NOTHING_TO_UNDO');
  });

  it('a like (clear) leaves nothing to undo', async () => {
    await service.record(ME, ALICE);
    await service.clear(ME);

    expect(await code(service.undo(ME))).toBe('NOTHING_TO_UNDO');
    expect(await service.isAvailable(ME)).toBe(false);
  });

  it('keeps each user their own step', async () => {
    await service.record(ME, ALICE);

    expect(await service.isAvailable(BOB)).toBe(false);
    expect(await service.isAvailable(ME)).toBe(true);
  });

  describe('a target that can no longer be shown is UNDO_UNAVAILABLE and the step is spent', () => {
    const cases: Array<[string, () => void]> = [
      [
        'blocked by the viewer or blocked the viewer (either direction)',
        () => prisma.block.findFirst.mockResolvedValue({ id: 'b' }),
      ],
      ['reported by the viewer', () => prisma.report.findFirst.mockResolvedValue({ id: 'r' })],
      ['liked by the viewer today', () => prisma.like.findFirst.mockResolvedValue({ id: 'l' })],
      ['matched with the viewer', () => prisma.match.findFirst.mockResolvedValue({ id: 'm' })],
      [
        'paused, inactive or deleted (no eligible profile row)',
        () => prisma.profile.findFirst.mockResolvedValue(null),
      ],
    ];

    it.each(cases)('%s', async (_name, arrange) => {
      arrange();
      await service.record(ME, ALICE);

      expect(await code(service.undo(ME))).toBe('UNDO_UNAVAILABLE');
      expect(await code(service.undo(ME))).toBe('NOTHING_TO_UNDO');
    });

    it('uses the feed like exclusion: only likes since the start of today count (T-171)', async () => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      try {
        const now = new Date('2026-11-30T15:00:00Z');
        jest.setSystemTime(now);
        await service.record(ME, ALICE);
        await service.undo(ME);

        const start = startOfUserDay(now, null);
        expect(prisma.like.findFirst.mock.calls[0][0].where).toEqual(
          activeLikeWhere(ME, start, ALICE)
        );
        expect(prisma.like.findFirst.mock.calls[0][0].where.createdAt.gte).toEqual(
          new Date('2026-11-30T00:00:00Z')
        );
      } finally {
        jest.useRealTimers();
      }
    });

    it("uses the viewer's own day, not the server's (T-197)", async () => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      try {
        // 23:30 UTC on the 30th is already 12:30 on 1 December in Auckland (UTC+13)
        jest.setSystemTime(new Date('2026-11-30T23:30:00Z'));
        prisma.user.findUnique.mockResolvedValue({ timezone: 'Pacific/Auckland' });
        await service.record(ME, ALICE);
        await service.undo(ME);

        expect(prisma.user.findUnique).toHaveBeenCalledWith({
          where: { id: ME },
          select: { timezone: true },
        });
        expect(prisma.like.findFirst.mock.calls[0][0].where.createdAt.gte).toEqual(
          new Date('2026-11-30T11:00:00Z')
        );
      } finally {
        jest.useRealTimers();
      }
    });

    it('a like created before today does not block undo (no like row in the window)', async () => {
      // the mock models the DB filter: nothing in the window -> findFirst returns null
      prisma.like.findFirst.mockResolvedValue(null);
      await service.record(ME, ALICE);

      const { profile } = await service.undo(ME);

      expect(profile.id).toBe(ALICE);
    });

    it('checks the block in both directions', async () => {
      await service.record(ME, ALICE);
      await service.undo(ME);

      expect(prisma.block.findFirst.mock.calls[0][0].where.OR).toEqual([
        { blockerUserId: ME, blockedUserId: ALICE },
        { blockerUserId: ALICE, blockedUserId: ME },
      ]);
    });

    it('never brings the viewer back to themselves', async () => {
      await service.record(ME, ME);

      expect(await code(service.undo(ME))).toBe('UNDO_UNAVAILABLE');
      expect(prisma.profile.findFirst).not.toHaveBeenCalled();
    });

    it('treats a malformed stored id as unavailable without touching the database', async () => {
      await service.record(ME, 'not-a-uuid');

      expect(await code(service.undo(ME))).toBe('UNDO_UNAVAILABLE');
      expect(prisma.profile.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('isAvailable', () => {
    it('is false without a pass', async () => {
      expect(await service.isAvailable(ME)).toBe(false);
    });

    it('is true for an eligible pass and does not consume it', async () => {
      await service.record(ME, ALICE);

      expect(await service.isAvailable(ME)).toBe(true);
      expect(await service.isAvailable(ME)).toBe(true);
      await expect(service.undo(ME)).resolves.toHaveProperty('profile.id', ALICE);
    });

    it('is false when the target became ineligible, and still does not consume', async () => {
      await service.record(ME, ALICE);
      prisma.block.findFirst.mockResolvedValue({ id: 'b' });

      expect(await service.isAvailable(ME)).toBe(false);
      prisma.block.findFirst.mockResolvedValue(null);
      expect(await service.isAvailable(ME)).toBe(true);
    });
  });
});
