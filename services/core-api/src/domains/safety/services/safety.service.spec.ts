/**
 * Safety Service - unit tests
 */

import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { SafetyService } from './safety.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SafetyEventsService } from './safety-events.service';
import { ModerationActionDto, ReportReasonDto, ReviewStatusDto } from '../dto/safety.dto';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const ADMIN = '33333333-3333-4333-8333-333333333333';
const CREATED = new Date('2026-01-01T00:00:00Z');

function makePrisma() {
  const prisma: any = {
    user: { findUnique: jest.fn().mockResolvedValue({ id: OTHER }), updateMany: jest.fn() },
    block: {
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ id: 'b1', blockedUserId: OTHER, createdAt: CREATED }),
      deleteMany: jest.fn(),
      findMany: jest.fn(),
    },
    match: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    report: {
      create: jest.fn().mockResolvedValue({ id: 'r1', status: 'PENDING' }),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
    },
    conversation: { findUnique: jest.fn() },
  };
  prisma.$transaction = jest.fn((cb: (tx: any) => unknown) => cb(prisma));
  return prisma;
}

describe('SafetyService', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: SafetyService;
  let events: SafetyEventsService;

  beforeEach(() => {
    prisma = makePrisma();
    events = new SafetyEventsService();
    service = new SafetyService(prisma as any, events);
  });

  describe('blockUser', () => {
    it('rejects self-block with 400', async () => {
      await expect(service.blockUser(ME, { blockedUserId: ME })).rejects.toThrow(
        BadRequestException
      );
      expect(prisma.block.createMany).not.toHaveBeenCalled();
    });

    it('404s when the target does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.blockUser(ME, { blockedUserId: OTHER })).rejects.toThrow(
        NotFoundException
      );
    });

    it('is idempotent: repeated blocks return the same shape (skipDuplicates)', async () => {
      const first = await service.blockUser(ME, { blockedUserId: OTHER, reason: 'x' });
      const second = await service.blockUser(ME, { blockedUserId: OTHER });

      expect(first).toEqual({ id: 'b1', blockedUserId: OTHER, createdAt: CREATED });
      expect(second).toEqual(first);
      expect(prisma.block.createMany).toHaveBeenCalledTimes(2);
      expect(prisma.block.createMany.mock.calls[0][0].skipDuplicates).toBe(true);
    });

    it('emits a user-blocked event', async () => {
      const listener = jest.fn();
      events.onUserBlocked(listener);
      await service.blockUser(ME, { blockedUserId: OTHER });
      expect(listener).toHaveBeenCalledWith({ blockerUserId: ME, blockedUserId: OTHER });
    });

    it('also blocks a closed-kindly (UNMATCHED) match; unblocking leaves the match BLOCKED (close, block, unblock)', async () => {
      await service.blockUser(ME, { blockedUserId: OTHER });
      await service.unblockUser(ME, OTHER);

      const call = prisma.match.updateMany.mock.calls[0]![0];
      expect(call.where.status.in).toContain('UNMATCHED');
      expect(call.data).toEqual({ status: 'BLOCKED' });
      // unblock only deletes the block row; the match is not revived
      expect(prisma.match.updateMany).toHaveBeenCalledTimes(1);
    });

    it('turns an ACTIVE match between the pair (either order) into BLOCKED', async () => {
      await service.blockUser(ME, { blockedUserId: OTHER });

      expect(prisma.match.updateMany).toHaveBeenCalledWith({
        where: {
          status: { in: ['ACTIVE', 'UNMATCHED'] },
          OR: [
            { user1Id: ME, user2Id: OTHER },
            { user1Id: OTHER, user2Id: ME },
          ],
        },
        data: { status: 'BLOCKED' },
      });
    });
  });

  describe('unblockUser / listBlocks', () => {
    it('deletes only the blocker->blocked row', async () => {
      await service.unblockUser(ME, OTHER);
      expect(prisma.block.deleteMany).toHaveBeenCalledWith({
        where: { blockerUserId: ME, blockedUserId: OTHER },
      });
      expect(prisma.match.updateMany).not.toHaveBeenCalled();
    });

    it('maps blocks with the profile display name', async () => {
      prisma.block.findMany.mockResolvedValue([
        { blockedUserId: OTHER, createdAt: CREATED, blocked: { profile: { displayName: 'Bob' } } },
        { blockedUserId: ADMIN, createdAt: CREATED, blocked: { profile: null } },
      ]);
      await expect(service.listBlocks(ME)).resolves.toEqual([
        { blockedUserId: OTHER, displayName: 'Bob', createdAt: CREATED },
        { blockedUserId: ADMIN, displayName: null, createdAt: CREATED },
      ]);
    });

    it('bounds the list: newest first, default 200, explicit limit honoured', async () => {
      prisma.block.findMany.mockResolvedValue([]);
      await service.listBlocks(ME);
      await service.listBlocks(ME, 5);
      expect(prisma.block.findMany.mock.calls[0][0]).toMatchObject({
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      expect(prisma.block.findMany.mock.calls[1][0].take).toBe(5);
    });

    it('warns without user ids when the list hits its limit, and stays quiet below it', async () => {
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const row = { blockedUserId: OTHER, createdAt: CREATED, blocked: { profile: null } };
      prisma.block.findMany.mockResolvedValue([row, row]);

      await service.listBlocks(ME, 2);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toContain('limit (2)');
      expect(String(warn.mock.calls[0]?.[0])).not.toContain(ME);

      warn.mockClear();
      await service.listBlocks(ME, 3);
      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });
  });

  describe('createReport', () => {
    it('rejects self-report with 400', async () => {
      await expect(
        service.createReport(ME, { reportedUserId: ME, reason: ReportReasonDto.SPAM })
      ).rejects.toThrow(BadRequestException);
    });

    it('creates the report AND a block, returning {id, status}', async () => {
      const result = await service.createReport(ME, {
        reportedUserId: OTHER,
        reason: ReportReasonDto.HARASSMENT,
        description: 'rude',
      });

      expect(result).toEqual({ id: 'r1', status: 'PENDING' });
      expect(prisma.report.create).toHaveBeenCalledWith({
        data: { reporterId: ME, reportedId: OTHER, reason: 'HARASSMENT', description: 'rude' },
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.block.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.match.updateMany).toHaveBeenCalledTimes(1);
    });

    it('rejects a conversation that does not involve both users', async () => {
      prisma.conversation.findUnique.mockResolvedValue({
        match: { user1Id: ME, user2Id: ADMIN },
      });
      await expect(
        service.createReport(ME, {
          reportedUserId: OTHER,
          reason: ReportReasonDto.SPAM,
          conversationId: 'c1',
        })
      ).rejects.toThrow(BadRequestException);
      expect(prisma.report.create).not.toHaveBeenCalled();
    });
  });

  describe('listReports ordering', () => {
    it('lists UNDERAGE/SCAM first, then the rest oldest-first, with meta', async () => {
      prisma.report.count.mockResolvedValueOnce(2).mockResolvedValueOnce(3);
      prisma.report.findMany
        .mockResolvedValueOnce([{ id: 'p1' }, { id: 'p2' }])
        .mockResolvedValueOnce([{ id: 'n1' }, { id: 'n2' }]);

      const result = await service.listReports({ page: 1, limit: 4 });

      expect(result.data.map((r: any) => r.id)).toEqual(['p1', 'p2', 'n1', 'n2']);
      expect(result.meta).toEqual({ total: 5, page: 1, limit: 4 });
      const [priorityCall, normalCall] = prisma.report.findMany.mock.calls;
      expect(priorityCall[0].where.reason).toEqual({ in: ['UNDERAGE', 'SCAM'] });
      expect(priorityCall[0].orderBy).toEqual({ createdAt: 'asc' });
      expect(normalCall[0].where.reason).toEqual({ notIn: ['UNDERAGE', 'SCAM'] });
      expect(normalCall[0].take).toBe(2);
      expect(normalCall[0].skip).toBe(0);
    });

    it('skips the priority set on later pages and applies the status filter', async () => {
      prisma.report.count.mockResolvedValueOnce(2).mockResolvedValueOnce(10);
      prisma.report.findMany.mockResolvedValueOnce([{ id: 'n3' }]);

      const result = await service.listReports({ status: 'PENDING' as any, page: 2, limit: 3 });

      expect(prisma.report.findMany).toHaveBeenCalledTimes(1);
      const call = prisma.report.findMany.mock.calls[0][0];
      expect(call.where).toEqual({ status: 'PENDING', reason: { notIn: ['UNDERAGE', 'SCAM'] } });
      expect(call.skip).toBe(1); // page 2 skips 3 rows, 2 of them priority
      expect(call.take).toBe(3);
      expect(result.meta.total).toBe(12);
    });
  });

  describe('updateReport', () => {
    beforeEach(() => {
      prisma.report.findUnique.mockResolvedValue({ id: 'r1', reportedId: OTHER });
      prisma.report.update.mockResolvedValue({ id: 'r1', status: 'RESOLVED' });
    });

    it('404s for an unknown report', async () => {
      prisma.report.findUnique.mockResolvedValue(null);
      await expect(
        service.updateReport(ADMIN, 'r1', { status: ReviewStatusDto.RESOLVED })
      ).rejects.toThrow(NotFoundException);
    });

    it('sets reviewedAt/reviewedBy and leaves the account alone without an action', async () => {
      await service.updateReport(ADMIN, 'r1', { status: ReviewStatusDto.DISMISSED });
      const data = prisma.report.update.mock.calls[0][0].data;
      expect(data.status).toBe('DISMISSED');
      expect(data.reviewedBy).toBe(ADMIN);
      expect(data.reviewedAt).toBeInstanceOf(Date);
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('runs the report update and the account change in one transaction', async () => {
      await service.updateReport(ADMIN, 'r1', {
        status: ReviewStatusDto.RESOLVED,
        action: ModerationActionDto.SUSPEND,
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('SUSPEND only affects ACTIVE accounts (never downgrades BANNED/DELETED)', async () => {
      await service.updateReport(ADMIN, 'r1', {
        status: ReviewStatusDto.RESOLVED,
        action: ModerationActionDto.SUSPEND,
      });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: OTHER, accountStatus: 'ACTIVE' },
        data: { accountStatus: 'SUSPENDED' },
      });
    });

    it('BAN applies to ACTIVE/SUSPENDED accounts only and sets BANNED', async () => {
      await service.updateReport(ADMIN, 'r1', {
        status: ReviewStatusDto.RESOLVED,
        action: ModerationActionDto.BAN,
      });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: OTHER, accountStatus: { in: ['ACTIVE', 'SUSPENDED'] } },
        data: { accountStatus: 'BANNED' },
      });
    });

    describe('stored action', () => {
      const run = (action: ModerationActionDto | undefined, count: number) => {
        prisma.user.updateMany.mockResolvedValue({ count });
        return service
          .updateReport(ADMIN, 'r1', { status: ReviewStatusDto.RESOLVED, action })
          .then(() => prisma.report.update.mock.calls[0][0].data.action);
      };

      it('stores SUSPEND when the account was really suspended', async () => {
        expect(await run(ModerationActionDto.SUSPEND, 1)).toBe('SUSPEND');
      });
      it('stores BAN when the account was really banned', async () => {
        expect(await run(ModerationActionDto.BAN, 1)).toBe('BAN');
      });
      it('stores NONE for an explicit NONE', async () => {
        expect(await run(ModerationActionDto.NONE, 0)).toBe('NONE');
      });
      it('stores NONE when no action is given', async () => {
        expect(await run(undefined, 0)).toBe('NONE');
      });
      it('keeps an earlier sanction when a later review changes nothing, and the reporter sees action taken', async () => {
        // Step 1: REVIEWING with SUSPEND really suspends the account.
        prisma.user.updateMany.mockResolvedValue({ count: 1 });
        await service.updateReport(ADMIN, 'r1', {
          status: ReviewStatusDto.REVIEWING,
          action: ModerationActionDto.SUSPEND,
        });
        const stored1 = prisma.report.update.mock.calls[0][0].data.action;
        expect(stored1).toBe('SUSPEND');

        // Step 2: RESOLVED with no action; the stored report already carries SUSPEND.
        prisma.report.findUnique.mockResolvedValue({
          id: 'r1',
          reportedId: OTHER,
          action: stored1,
        });
        prisma.user.updateMany.mockClear();
        await service.updateReport(ADMIN, 'r1', { status: ReviewStatusDto.RESOLVED });
        const data2 = prisma.report.update.mock.calls[1][0].data;
        expect(data2.action).toBe('SUSPEND');
        expect(prisma.user.updateMany).not.toHaveBeenCalled();

        // The reporter's view of that stored state.
        prisma.report.count.mockResolvedValue(1);
        prisma.report.findMany.mockResolvedValue([
          {
            id: 'r1',
            createdAt: CREATED,
            reason: 'SPAM',
            status: data2.status,
            reviewedAt: data2.reviewedAt,
            action: data2.action,
            reported: { accountStatus: 'SUSPENDED', profile: { displayName: 'Sam' } },
          },
        ]);
        const mine = await service.listMyReports(ME, {});
        expect(mine.data[0]?.status).toBe('action_taken');
      });

      it('stores NONE when the account was already restricted (nothing changed)', async () => {
        expect(await run(ModerationActionDto.SUSPEND, 0)).toBe('NONE');
        prisma.report.update.mockClear();
        expect(await run(ModerationActionDto.BAN, 0)).toBe('NONE');
      });
    });

    it('NONE does not touch the account', async () => {
      await service.updateReport(ADMIN, 'r1', {
        status: ReviewStatusDto.RESOLVED,
        action: ModerationActionDto.NONE,
      });
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    describe('restriction event (live sockets are closed by the chat gateway)', () => {
      let restricted: jest.Mock;

      beforeEach(() => {
        restricted = jest.fn();
        events.onUserRestricted(restricted);
      });

      it.each([
        [ModerationActionDto.SUSPEND, 'SUSPENDED'],
        [ModerationActionDto.BAN, 'BANNED'],
      ])('%s emits user_restricted(%s) for the reported user', async (action, status) => {
        prisma.user.updateMany.mockResolvedValue({ count: 1 });

        await service.updateReport(ADMIN, 'r1', { status: ReviewStatusDto.RESOLVED, action });

        expect(restricted).toHaveBeenCalledTimes(1);
        expect(restricted).toHaveBeenCalledWith({ userId: OTHER, status });
      });

      it('emits nothing when the account was not changed (already banned / deleted)', async () => {
        prisma.user.updateMany.mockResolvedValue({ count: 0 });

        await service.updateReport(ADMIN, 'r1', {
          status: ReviewStatusDto.RESOLVED,
          action: ModerationActionDto.SUSPEND,
        });

        expect(restricted).not.toHaveBeenCalled();
      });

      it.each([ModerationActionDto.NONE, undefined])(
        'emits nothing for action %s',
        async (action) => {
          await service.updateReport(ADMIN, 'r1', { status: ReviewStatusDto.RESOLVED, action });
          expect(restricted).not.toHaveBeenCalled();
        }
      );

      it('emits nothing when the transaction fails', async () => {
        prisma.user.updateMany.mockRejectedValue(new Error('db down'));

        await expect(
          service.updateReport(ADMIN, 'r1', {
            status: ReviewStatusDto.RESOLVED,
            action: ModerationActionDto.BAN,
          })
        ).rejects.toThrow('db down');
        expect(restricted).not.toHaveBeenCalled();
      });
    });
  });

  describe('listReports transaction', () => {
    it('counts and queries inside one transaction, using the transaction client only', async () => {
      const tx: any = {
        report: {
          count: jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2),
          findMany: jest
            .fn()
            .mockResolvedValueOnce([{ id: 'p1' }])
            .mockResolvedValueOnce([{ id: 'n1' }]),
        },
      };
      prisma.$transaction = jest.fn((cb: (t: any) => unknown) => cb(tx));

      const result = await service.listReports({ page: 1, limit: 2 });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.$transaction.mock.calls[0][1]).toEqual({ isolationLevel: 'RepeatableRead' });
      expect(tx.report.count).toHaveBeenCalledTimes(2);
      expect(tx.report.findMany).toHaveBeenCalledTimes(2);
      // nothing leaked outside the transaction
      expect(prisma.report.count).not.toHaveBeenCalled();
      expect(prisma.report.findMany).not.toHaveBeenCalled();
      expect(result.data.map((r: any) => r.id)).toEqual(['p1', 'n1']);
      expect(result.meta.total).toBe(3);
    });
  });
});

describe('SafetyService.listMyReports', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: 'r1',
    createdAt: CREATED,
    reason: 'SPAM',
    status: 'PENDING',
    reviewedAt: null,
    reported: { accountStatus: 'ACTIVE', profile: { displayName: 'Sam' } },
    ...over,
  });
  let prisma: ReturnType<typeof makePrisma>;
  let service: SafetyService;

  beforeEach(() => {
    prisma = makePrisma();
    service = new SafetyService(prisma as unknown as PrismaService, new SafetyEventsService());
  });

  it('only queries the caller own reports, newest first, paged', async () => {
    prisma.report.count.mockResolvedValue(45);
    prisma.report.findMany.mockResolvedValue([]);
    const res = await service.listMyReports(ME, { page: 3, limit: 10 });
    const args = prisma.report.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ reporterId: ME });
    expect(args.skip).toBe(20);
    expect(args.take).toBe(10);
    expect(args.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    expect(prisma.report.count).toHaveBeenCalledWith({ where: { reporterId: ME } });
    expect(res.meta).toEqual({ total: 45, page: 3, limit: 10 });
  });

  it('cannot see other users reports: the filter is always the caller id', async () => {
    prisma.report.count.mockResolvedValue(0);
    prisma.report.findMany.mockResolvedValue([]);
    await service.listMyReports(OTHER, {});
    expect(prisma.report.findMany.mock.calls[0][0].where).toEqual({ reporterId: OTHER });
  });

  it.each([
    ['PENDING', null, 'received'],
    ['REVIEWING', null, 'in_review'],
    ['REVIEWING', 'BAN', 'in_review'],
    ['DISMISSED', null, 'reviewed'],
    ['DISMISSED', 'NONE', 'reviewed'],
    ['RESOLVED', null, 'reviewed'],
    ['RESOLVED', 'NONE', 'reviewed'],
    ['RESOLVED', 'SUSPEND', 'action_taken'],
    ['RESOLVED', 'BAN', 'action_taken'],
  ])('maps %s with action %s to %s', async (status, action, expected) => {
    prisma.report.count.mockResolvedValue(1);
    prisma.report.findMany.mockResolvedValue([row({ status, action })]);
    const res = await service.listMyReports(ME, {});
    expect(res.data[0]?.status).toBe(expected);
  });

  it('returns reviewedAt only once the report is dismissed or resolved', async () => {
    prisma.report.count.mockResolvedValue(3);
    prisma.report.findMany.mockResolvedValue([
      row({ id: 'a', status: 'REVIEWING', reviewedAt: CREATED }),
      row({ id: 'b', status: 'DISMISSED', reviewedAt: CREATED }),
      row({ id: 'c', status: 'RESOLVED', reviewedAt: CREATED, action: 'BAN' }),
    ]);
    const res = await service.listMyReports(ME, {});
    expect(res.data.map((r) => r.reviewedAt)).toEqual([null, CREATED, CREATED]);
  });

  it('does not expose the raw action field', async () => {
    prisma.report.count.mockResolvedValue(1);
    prisma.report.findMany.mockResolvedValue([row({ status: 'RESOLVED', action: 'BAN' })]);
    const res = await service.listMyReports(ME, {});
    expect(res.data[0]).not.toHaveProperty('action');
  });

  it('never leaks account state, sanction, notes, reviewer or description', async () => {
    prisma.report.count.mockResolvedValue(1);
    prisma.report.findMany.mockResolvedValue([
      row({
        status: 'RESOLVED',
        reviewedAt: CREATED,
        reviewedBy: ADMIN,
        description: 'secret note',
        reported: { accountStatus: 'BANNED', profile: { displayName: 'Sam' } },
      }),
    ]);
    const res = await service.listMyReports(ME, {});
    expect(JSON.stringify(res)).not.toMatch(/BANNED|accountStatus|reviewedBy|secret note/);
    expect(Object.keys(res.data[0] as object).sort()).toEqual(
      ['createdAt', 'id', 'reason', 'reportedName', 'reviewedAt', 'status'].sort()
    );
    expect(res.data[0]?.reportedName).toBe('Sam');
    const select = prisma.report.findMany.mock.calls[0][0].select;
    expect(select.description).toBeUndefined();
    expect(select.reviewedBy).toBeUndefined();
  });

  it('hides the name when the reported account is deleted', async () => {
    prisma.report.count.mockResolvedValue(1);
    prisma.report.findMany.mockResolvedValue([
      row({ reported: { accountStatus: 'DELETED', profile: { displayName: 'Sam' } } }),
    ]);
    const res = await service.listMyReports(ME, {});
    expect(res.data[0]?.reportedName).toBeNull();
  });

  it('has no reviewed date while pending', async () => {
    prisma.report.count.mockResolvedValue(1);
    prisma.report.findMany.mockResolvedValue([row({ reviewedAt: CREATED })]);
    const res = await service.listMyReports(ME, {});
    expect(res.data[0]?.reviewedAt).toBeNull();
  });
});
