/**
 * Received Likes Service - Unit Tests (T-119 / T-125)
 */

import { Logger } from '@nestjs/common';
import { ReceivedLikesService } from './received-likes.service';

const mockPrisma: any = {
  like: { findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn(), updateMany: jest.fn() },
  match: { findMany: jest.fn() },
  block: { findMany: jest.fn() },
  report: { findMany: jest.fn() },
};

const SENDER_FILTER = {
  accountStatus: 'ACTIVE',
  deletedAt: null,
  profilePausedAt: null,
  profile: { isNot: null },
};

function likeRow(over: Record<string, unknown> = {}) {
  return {
    id: 'like-1',
    fromUserId: 'sender-1',
    createdAt: new Date('2026-11-29T10:00:00Z'),
    expiresAt: new Date('2026-12-02T10:00:00Z'),
    targetType: 'photo',
    targetId: 'photo-9',
    note: 'Nice trail',
    fromUser: {
      photoVerified: true,
      photoVerifiedPhotoId: 'ph-1',
      soulIdVerified: false,
      profile: {
        displayName: 'Sam',
        dateOfBirth: new Date('1990-01-01T00:00:00Z'),
        photos: [
          { id: 'ph-2', url: 'https://img/2.jpg', isPrimary: false, order: 1 },
          { id: 'ph-1', url: 'https://img/1.jpg', isPrimary: true, order: 0 },
        ],
      },
    },
    ...over,
  };
}

const mockDiscovery = { likeProfile: jest.fn() };

describe('ReceivedLikesService', () => {
  let service: ReceivedLikesService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.like.findMany.mockResolvedValue([]);
    mockPrisma.like.count.mockResolvedValue(0);
    mockPrisma.block.findMany.mockResolvedValue([]);
    mockPrisma.report.findMany.mockResolvedValue([]);
    mockPrisma.match.findMany.mockResolvedValue([]);
    mockPrisma.like.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.like.findFirst.mockResolvedValue(null);
    service = new ReceivedLikesService(mockPrisma, mockDiscovery as never);
  });

  describe('getSummary', () => {
    it('A1: selects targetType and targetId only and leaks no sender id', async () => {
      mockPrisma.like.count.mockResolvedValue(2);
      mockPrisma.like.findMany.mockResolvedValue([
        { targetType: 'photo', targetId: 'photo-9' },
        { targetType: null, targetId: null },
      ]);

      const result = await service.getSummary('user-me', false);

      const args = mockPrisma.like.findMany.mock.calls[0][0];
      expect(args.select).toEqual({ targetType: true, targetId: true });
      expect(result).toEqual({
        count: 2,
        identityVisible: false,
        items: [{ target: { type: 'photo', id: 'photo-9' } }, { target: null }],
        truncated: false,
      });
      expect(Object.keys(result).sort()).toEqual([
        'count',
        'identityVisible',
        'items',
        'truncated',
      ]);
      const json = JSON.stringify(result);
      expect(json).not.toContain('sender-1');
      expect(json).not.toContain('fromUserId');
      expect(args.take).toBe(100);
      expect(args.orderBy).toEqual({ createdAt: 'desc' });
    });

    it('F4: truncated is true when the count is more than the items returned', async () => {
      mockPrisma.like.count.mockResolvedValue(130);
      mockPrisma.like.findMany.mockResolvedValue(
        Array.from({ length: 100 }, () => ({ targetType: null, targetId: null }))
      );

      const result = await service.getSummary('user-me', true);

      expect(result.count).toBe(130);
      expect(result.items).toHaveLength(100);
      expect(result.truncated).toBe(true);
    });

    it('F4: truncated is false when everything fits (including exactly at the cap)', async () => {
      mockPrisma.like.count.mockResolvedValue(100);
      mockPrisma.like.findMany.mockResolvedValue(
        Array.from({ length: 100 }, () => ({ targetType: null, targetId: null }))
      );

      expect((await service.getSummary('user-me', false)).truncated).toBe(false);

      mockPrisma.like.count.mockResolvedValue(0);
      mockPrisma.like.findMany.mockResolvedValue([]);
      expect((await service.getSummary('user-me', false)).truncated).toBe(false);
    });

    it('A1: count uses the same where as the item query', async () => {
      await service.getSummary('user-me', false);

      expect(mockPrisma.like.count.mock.calls[0][0].where).toEqual(
        mockPrisma.like.findMany.mock.calls[0][0].where
      );
    });

    it('T-221: free callers get the same filter as Premium (blocks and reports both ways)', async () => {
      mockPrisma.block.findMany.mockResolvedValue([
        { blockerUserId: 'user-me', blockedUserId: 'sender-1' },
      ]);

      await service.getSummary('user-me', false);

      expect(mockPrisma.block.findMany).toHaveBeenCalled();
      expect(mockPrisma.report.findMany).toHaveBeenCalled();
      const where = mockPrisma.like.findMany.mock.calls[0][0].where;
      expect(where.fromUserId).toEqual({ notIn: ['sender-1'] });
      expect(where.toUserId).toBe('user-me');
      expect(where.expiresAt.gt).toBeInstanceOf(Date);
      expect(where.fromUser).toEqual(SENDER_FILTER);
    });

    it('A2: premium callers exclude blocks in both directions', async () => {
      mockPrisma.block.findMany.mockResolvedValue([
        { blockerUserId: 'user-me', blockedUserId: 'b1' },
        { blockerUserId: 'b2', blockedUserId: 'user-me' },
      ]);

      const result = await service.getSummary('user-me', true);

      const where = mockPrisma.like.findMany.mock.calls[0][0].where;
      expect(where.fromUserId).toEqual({ notIn: ['b1', 'b2'] });
      expect(where.fromUser).toEqual(SENDER_FILTER);
      expect(mockPrisma.like.count.mock.calls[0][0].where.fromUserId).toEqual({
        notIn: ['b1', 'b2'],
      });
      expect(result.identityVisible).toBe(true);
    });
  });

  describe('matched and dismissed (review round 1)', () => {
    const matches = [
      { user1Id: 'm1', user2Id: 'user-me' },
      { user1Id: 'user-me', user2Id: 'm2' },
    ];

    it.each([
      ['free summary', (svc: ReceivedLikesService) => svc.getSummary('user-me', false)],
      ['premium summary', (svc: ReceivedLikesService) => svc.getSummary('user-me', true)],
      ['premium list', (svc: ReceivedLikesService) => svc.getList('user-me')],
    ])('%s leaves out matched senders and dismissed likes', async (_n, call) => {
      mockPrisma.match.findMany.mockResolvedValue(matches);

      await call(service);

      expect(mockPrisma.match.findMany.mock.calls[0][0].where).toEqual({
        OR: [{ user1Id: 'user-me' }, { user2Id: 'user-me' }],
      });
      const where = mockPrisma.like.findMany.mock.calls[0][0].where;
      expect([...where.fromUserId.notIn].sort()).toEqual(['m1', 'm2']);
      expect(where.dismissedAt).toBeNull();
    });

    it('match rows of any status count, so a block cannot hide or reveal a like through a match (review round 3)', async () => {
      await service.getSummary('user-me', false);

      expect(mockPrisma.match.findMany.mock.calls[0][0].where).not.toHaveProperty('status');
    });

    it('dismiss only touches the caller own, not yet dismissed like', async () => {
      await service.dismiss('user-me', 'like-1');

      const args = mockPrisma.like.updateMany.mock.calls[0][0];
      expect(args.where).toEqual({ id: 'like-1', toUserId: 'user-me', dismissedAt: null });
      expect(args.data.dismissedAt).toBeInstanceOf(Date);
    });

    it('dismiss resolves quietly when nothing matched', async () => {
      mockPrisma.like.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.dismiss('user-me', 'other')).resolves.toBeUndefined();
    });
  });

  describe('reports', () => {
    const reports = [
      { reporterId: 'user-me', reportedId: 'r1' },
      { reporterId: 'r2', reportedId: 'user-me' },
    ];

    it('premium summary excludes reported pairs both ways, merged with blocks', async () => {
      mockPrisma.block.findMany.mockResolvedValue([
        { blockerUserId: 'b1', blockedUserId: 'user-me' },
      ]);
      mockPrisma.report.findMany.mockResolvedValue(reports);

      await service.getSummary('user-me', true);

      expect(mockPrisma.report.findMany.mock.calls[0][0].where).toEqual({
        OR: [{ reporterId: 'user-me' }, { reportedId: 'user-me' }],
      });
      const notIn = mockPrisma.like.findMany.mock.calls[0][0].where.fromUserId.notIn;
      expect([...notIn].sort()).toEqual(['b1', 'r1', 'r2']);
    });

    it('premium list excludes reported pairs both ways', async () => {
      mockPrisma.report.findMany.mockResolvedValue(reports);

      await service.getList('user-me');

      const notIn = mockPrisma.like.findMany.mock.calls[0][0].where.fromUserId.notIn;
      expect([...notIn].sort()).toEqual(['r1', 'r2']);
    });
  });

  describe('getList: capped list signal (T-197)', () => {
    it('reports total and truncated=true when more likes exist than the list returns', async () => {
      mockPrisma.like.count.mockResolvedValue(140);
      mockPrisma.like.findMany.mockResolvedValue(
        Array.from({ length: 100 }, (_v, i) => likeRow({ id: `like-${i}` }))
      );

      const result = await service.getList('user-me');

      expect(result.likes).toHaveLength(100);
      expect(result.total).toBe(140);
      expect(result.truncated).toBe(true);
      // the same where for the count and the rows
      expect(mockPrisma.like.count.mock.calls[0][0].where).toEqual(
        mockPrisma.like.findMany.mock.calls[0][0].where
      );
    });

    it('truncated is false when the list holds everything', async () => {
      mockPrisma.like.count.mockResolvedValue(1);
      mockPrisma.like.findMany.mockResolvedValue([likeRow()]);

      const result = await service.getList('user-me');

      expect(result).toMatchObject({ total: 1, truncated: false });
      expect(result.likes).toHaveLength(1);
    });
  });

  describe('getList', () => {
    it('A3: builds liker from the allow-list in one query, without privateNote', async () => {
      mockPrisma.like.findMany.mockResolvedValue([likeRow()]);

      const { likes } = await service.getList('user-me');
      const first = likes[0] as (typeof likes)[number];

      expect(mockPrisma.like.findMany).toHaveBeenCalledTimes(1);
      const select = mockPrisma.like.findMany.mock.calls[0][0].select;
      expect(select).not.toHaveProperty('privateNote');
      expect(select.fromUser.select.profile.select.photos.orderBy).toEqual({ order: 'asc' });
      expect(Object.keys(first.liker).sort()).toEqual([
        'age',
        'displayName',
        'id',
        'photoUrl',
        'verified',
      ]);
      expect(first.liker).toMatchObject({
        id: 'sender-1',
        displayName: 'Sam',
        photoUrl: 'https://img/1.jpg',
        verified: true,
      });
      expect(first.liker.age).toBeGreaterThanOrEqual(35);
      expect(first).toMatchObject({
        id: 'like-1',
        fromUserId: 'sender-1',
        target: { type: 'photo', id: 'photo-9' },
        note: 'Nice trail',
      });
      expect(Object.keys(first).sort()).toEqual([
        'createdAt',
        'expiresAt',
        'fromUserId',
        'id',
        'liker',
        'note',
        'target',
      ]);
      expect(JSON.stringify(likes)).not.toContain('privateNote');
    });

    it('A3: uses the blocked-both-ways, live, active-sender where', async () => {
      mockPrisma.block.findMany.mockResolvedValue([
        { blockerUserId: 'user-me', blockedUserId: 'b1' },
      ]);

      await service.getList('user-me');

      const args = mockPrisma.like.findMany.mock.calls[0][0];
      expect(args.where.fromUserId).toEqual({ notIn: ['b1'] });
      expect(args.where.fromUser).toEqual(SENDER_FILTER);
      expect(args.take).toBe(100);
    });

    it('A3: drops a like whose sender has no profile row; null photo and soulId verified', async () => {
      mockPrisma.like.findMany.mockResolvedValue([
        likeRow({ id: 'no-profile', fromUser: { photoVerified: false, profile: null } }),
        likeRow({
          id: 'no-photo',
          targetType: null,
          targetId: null,
          fromUser: {
            photoVerified: false,
            photoVerifiedPhotoId: null,
            soulIdVerified: true,
            profile: {
              displayName: 'Kim',
              dateOfBirth: new Date('1995-06-01T00:00:00Z'),
              photos: [],
            },
          },
        }),
      ]);

      const { likes } = await service.getList('user-me');
      const first = likes[0] as (typeof likes)[number];

      expect(likes).toHaveLength(1);
      expect(first.id).toBe('no-photo');
      expect(first.target).toBeNull();
      expect(first.liker.photoUrl).toBeNull();
      expect(first.liker.verified).toBe(true);
    });

    it('A3: not verified when the verified photo is not the lead photo', async () => {
      const row = likeRow();
      row.fromUser.photoVerifiedPhotoId = 'ph-2';
      mockPrisma.like.findMany.mockResolvedValue([row]);

      const { likes } = await service.getList('user-me');
      const first = likes[0] as (typeof likes)[number];

      expect(first.liker.verified).toBe(false);
    });

    it('warns without user ids when the list hits the cap', async () => {
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      mockPrisma.like.findMany.mockResolvedValue(
        Array.from({ length: 100 }, (_, i) => likeRow({ id: `l${i}` }))
      );

      await service.getList('user-me');

      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toContain('limit (100)');
      expect(String(warn.mock.calls[0]?.[0])).not.toContain('user-me');
      warn.mockRestore();
    });
  });

  describe('getNext (T-221)', () => {
    it('returns null and the count when nobody is waiting', async () => {
      const result = await service.getNext('user-me');

      expect(result).toEqual({ like: null, count: 0 });
    });

    it('asks for a like with a comment first, newest first, and uses the shared filter', async () => {
      mockPrisma.like.count.mockResolvedValue(3);
      mockPrisma.like.findFirst.mockResolvedValueOnce(likeRow({ id: 'with-note' }));

      const result = await service.getNext('user-me');

      const first = mockPrisma.like.findFirst.mock.calls[0][0];
      expect(first.where.note).toEqual({ not: null });
      expect(first.orderBy).toEqual({ createdAt: 'desc' });
      expect(first.where.toUserId).toBe('user-me');
      expect(first.where.dismissedAt).toBeNull();
      expect(first.where.fromUser).toEqual(SENDER_FILTER);
      expect(mockPrisma.like.findFirst).toHaveBeenCalledTimes(1);
      expect(result.count).toBe(3);
      expect(result.like).toMatchObject({
        id: 'with-note',
        note: 'Nice trail',
        target: { type: 'photo', id: 'photo-9' },
        liker: {
          id: 'sender-1',
          displayName: 'Sam',
          photoUrl: 'https://img/1.jpg',
          verified: true,
        },
      });
    });

    it('falls back to the newest like without a comment', async () => {
      mockPrisma.like.count.mockResolvedValue(1);
      mockPrisma.like.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(
          likeRow({ id: 'plain', note: null, targetType: null, targetId: null })
        );

      const result = await service.getNext('user-me');

      const second = mockPrisma.like.findFirst.mock.calls[1][0];
      expect(second.where).not.toHaveProperty('note');
      expect(second.orderBy).toEqual({ createdAt: 'desc' });
      expect(result.like).toMatchObject({ id: 'plain', note: null, target: null });
    });

    it('excludes blocked, reported and matched senders for free callers too', async () => {
      mockPrisma.block.findMany.mockResolvedValue([
        { blockerUserId: 'b1', blockedUserId: 'user-me' },
      ]);
      mockPrisma.report.findMany.mockResolvedValue([{ reporterId: 'user-me', reportedId: 'r1' }]);
      mockPrisma.match.findMany.mockResolvedValue([{ user1Id: 'm1', user2Id: 'user-me' }]);

      await service.getNext('user-me');

      const where = mockPrisma.like.findFirst.mock.calls[0][0].where;
      expect([...where.fromUserId.notIn].sort()).toEqual(['b1', 'm1', 'r1']);
      expect(mockPrisma.like.count.mock.calls[0][0].where).toEqual(
        expect.objectContaining({ fromUserId: where.fromUserId })
      );
    });

    it('shows nothing for a sender without a profile row but still reports the count', async () => {
      mockPrisma.like.count.mockResolvedValue(1);
      mockPrisma.like.findFirst.mockResolvedValueOnce(
        likeRow({ fromUser: { photoVerified: false, soulIdVerified: false, profile: null } })
      );

      const result = await service.getNext('user-me');

      expect(result.like).toBeNull();
    });

    it('never exposes the sender private note', async () => {
      mockPrisma.like.findFirst.mockResolvedValueOnce(likeRow());

      await service.getNext('user-me');

      const select = mockPrisma.like.findFirst.mock.calls[0][0].select;
      expect(select).not.toHaveProperty('privateNote');
    });

    it('count equals the summary count for the same state (no oracle between them)', async () => {
      mockPrisma.like.count.mockResolvedValue(4);
      mockPrisma.block.findMany.mockResolvedValue([
        { blockerUserId: 'user-me', blockedUserId: 'b1' },
      ]);

      const next = await service.getNext('user-me');
      const summary = await service.getSummary('user-me', false);

      expect(next.count).toBe(summary.count);
      const nextWhere = mockPrisma.like.count.mock.calls[0][0].where;
      const summaryWhere = mockPrisma.like.count.mock.calls[1][0].where;
      expect(nextWhere.fromUserId).toEqual(summaryWhere.fromUserId);
      expect(nextWhere.fromUser).toEqual(summaryWhere.fromUser);
    });
  });

  describe('likeBack (T-221)', () => {
    it('likes the sender as a response (no daily pick) when the like is visible', async () => {
      mockPrisma.like.findFirst.mockResolvedValue({ fromUserId: 'sender-1' });
      mockDiscovery.likeProfile.mockResolvedValue({ success: true, isMatch: true, matchId: 'm' });

      const result = await service.likeBack('user-me', 'like-1', false);

      const where = mockPrisma.like.findFirst.mock.calls[0][0].where;
      expect(where).toEqual(
        expect.objectContaining({ id: 'like-1', toUserId: 'user-me', dismissedAt: null })
      );
      expect(mockDiscovery.likeProfile).toHaveBeenCalledWith('user-me', 'sender-1', {}, false, {
        isResponse: true,
      });
      expect(result).toEqual({ success: true, isMatch: true, matchId: 'm' });
    });

    it('passes the Premium flag through', async () => {
      mockPrisma.like.findFirst.mockResolvedValue({ fromUserId: 'sender-1' });
      mockDiscovery.likeProfile.mockResolvedValue({ success: true, isMatch: false });

      await service.likeBack('user-me', 'like-1', true);

      expect(mockDiscovery.likeProfile.mock.calls[0][3]).toBe(true);
    });

    it('404 and no like when the like is not visible (someone else, blocked, dismissed, expired)', async () => {
      mockPrisma.like.findFirst.mockResolvedValue(null);

      await expect(service.likeBack('user-me', 'like-9', false)).rejects.toMatchObject({
        status: 404,
      });
      expect(mockDiscovery.likeProfile).not.toHaveBeenCalled();
    });

    it('applies the same block/report filter as the stream', async () => {
      mockPrisma.block.findMany.mockResolvedValue([
        { blockerUserId: 'b1', blockedUserId: 'user-me' },
      ]);
      mockPrisma.like.findFirst.mockResolvedValue(null);

      await expect(service.likeBack('user-me', 'like-1', false)).rejects.toBeDefined();

      expect(mockPrisma.like.findFirst.mock.calls[0][0].where.fromUserId).toEqual({
        notIn: ['b1'],
      });
    });
  });
});
