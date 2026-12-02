/**
 * User timezone (T-197): validation, first set, the once-per-24h change guard.
 */

import { BadRequestException } from '@nestjs/common';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UserTimezoneService } from './user-timezone.service';
import { SetTimezoneDto, TIMEZONE_CHANGE_WINDOW_MS } from '../dto/user-timezone.dto';

const USER = '11111111-1111-4111-8111-111111111111';
const NOW = new Date('2026-11-30T12:00:00Z');

interface UpdateArgs {
  where: { OR: { timezone?: null; timezoneUpdatedAt?: null | { lte: Date } }[] };
  data: { timezone: string; timezoneUpdatedAt: Date };
}

const prisma = {
  user: { findUnique: jest.fn(), updateMany: jest.fn() },
};

describe('UserTimezoneService', () => {
  let service: UserTimezoneService;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    jest.setSystemTime(NOW);
    service = new UserTimezoneService(prisma as never);
  });

  afterEach(() => jest.useRealTimers());

  const stored = (timezone: string | null) =>
    prisma.user.findUnique.mockResolvedValue({ timezone });

  describe('validation', () => {
    it.each([
      ['unknown zone', 'Mars/Olympus'],
      ['empty', ''],
      ['offset', '+02:00'],
      ['sql-ish', "UTC'; DROP TABLE users;--"],
      ['oversized', 'Europe/'.padEnd(4000, 'a')],
      ['not a string', 42 as unknown as string],
    ])('rejects %s with 400 and writes nothing', async (_label, value) => {
      stored(null);

      await expect(service.set(USER, value)).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('the 400 carries a code the client can read', async () => {
      const error = await service.set(USER, 'Nope/Nope').catch((e: BadRequestException) => e);

      expect((error as BadRequestException).getStatus()).toBe(400);
      expect((error as BadRequestException).getResponse()).toMatchObject({
        code: 'TIMEZONE_INVALID',
      });
    });

    it('stores the canonical name for a differently cased zone', async () => {
      stored(null);
      prisma.user.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.set(USER, 'europe/amsterdam');

      expect(result).toEqual({ timezone: 'Europe/Amsterdam', changed: true });
      expect(prisma.user.updateMany.mock.calls[0][0].data.timezone).toBe('Europe/Amsterdam');
    });

    describe('DTO', () => {
      const errorsFor = async (body: unknown) =>
        validate(plainToInstance(SetTimezoneDto, body as object));

      it('accepts a normal zone', async () => {
        expect(await errorsFor({ timezone: 'Europe/Amsterdam' })).toHaveLength(0);
      });

      it.each([
        ['missing', {}],
        ['empty', { timezone: '' }],
        ['not a string', { timezone: 5 }],
        ['over 64 characters', { timezone: 'a'.repeat(65) }],
      ])('rejects %s', async (_label, body) => {
        expect((await errorsFor(body)).length).toBeGreaterThan(0);
      });
    });
  });

  describe('first set', () => {
    it('is always accepted (null -> value) and stamps timezoneUpdatedAt', async () => {
      stored(null);
      prisma.user.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.set(USER, 'Pacific/Auckland');

      expect(result).toEqual({ timezone: 'Pacific/Auckland', changed: true });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: {
          id: USER,
          OR: [
            { timezone: null },
            { timezoneUpdatedAt: null },
            { timezoneUpdatedAt: { lte: new Date(NOW.getTime() - TIMEZONE_CHANGE_WINDOW_MS) } },
          ],
        },
        data: { timezone: 'Pacific/Auckland', timezoneUpdatedAt: NOW },
      });
    });
  });

  describe('changes', () => {
    it('sending the zone that is already stored is a no-op (the window is not pushed back)', async () => {
      stored('Europe/Amsterdam');

      const result = await service.set(USER, 'Europe/Amsterdam');

      expect(result).toEqual({ timezone: 'Europe/Amsterdam', changed: false });
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('a different zone after more than 24 h is accepted', async () => {
      stored('Europe/Amsterdam');
      prisma.user.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.set(USER, 'America/New_York');

      expect(result).toEqual({ timezone: 'America/New_York', changed: true });
    });

    it('a second change inside 24 h is ignored with the stored zone returned (200, no loop)', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({ timezone: 'Europe/Amsterdam' }) // before
        .mockResolvedValueOnce({ timezone: 'Europe/Amsterdam' }); // after the refused update
      prisma.user.updateMany.mockResolvedValue({ count: 0 }); // the 24 h condition did not match

      const result = await service.set(USER, 'Pacific/Auckland');

      expect(result).toEqual({ timezone: 'Europe/Amsterdam', changed: false });
    });

    it('the 24 h window is enforced in the database condition, so parallel changes cannot both pass', async () => {
      stored('Europe/Amsterdam');
      prisma.user.updateMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 });

      const [a, b] = await Promise.all([
        service.set(USER, 'Pacific/Auckland'),
        service.set(USER, 'Asia/Tokyo'),
      ]);

      expect([a.changed, b.changed].filter(Boolean)).toHaveLength(1);
      const where = prisma.user.updateMany.mock.calls[0][0].where;
      expect(where.OR).toContainEqual({
        timezoneUpdatedAt: { lte: new Date(NOW.getTime() - TIMEZONE_CHANGE_WINDOW_MS) },
      });
    });

    it('hopping zones every few hours never moves the stored zone more than once a day', async () => {
      // in-memory row with the same rule the UPDATE's WHERE applies
      const row = { timezone: null as string | null, timezoneUpdatedAt: null as Date | null };
      prisma.user.findUnique.mockImplementation(async () => ({ timezone: row.timezone }));
      prisma.user.updateMany.mockImplementation(async ({ where, data }: UpdateArgs) => {
        const ok = where.OR.some(
          (c) =>
            (c.timezone === null && row.timezone === null) ||
            (c.timezoneUpdatedAt === null && row.timezoneUpdatedAt === null) ||
            (c.timezoneUpdatedAt?.lte &&
              row.timezoneUpdatedAt &&
              row.timezoneUpdatedAt <= c.timezoneUpdatedAt.lte)
        );
        if (!ok) return { count: 0 };
        row.timezone = data.timezone;
        row.timezoneUpdatedAt = data.timezoneUpdatedAt;
        return { count: 1 };
      });

      const zones = ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Tokyo', 'America/Denver'];
      const accepted: string[] = [];
      for (let hour = 0; hour < 24; hour += 3) {
        jest.setSystemTime(new Date(NOW.getTime() + hour * 3_600_000));
        const result = await service.set(USER, zones[(hour / 3) % zones.length]!);
        if (result.changed) accepted.push(result.timezone!);
      }

      expect(accepted).toEqual(['Pacific/Kiritimati']);
      expect(row.timezone).toBe('Pacific/Kiritimati');
    });
  });
});
