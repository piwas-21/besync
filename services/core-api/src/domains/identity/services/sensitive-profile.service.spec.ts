/**
 * SensitiveProfileService (T-114): consent + value in ONE transaction, withdraw erases,
 * PREFER_NOT_TO_SAY needs consent too, idempotent withdraw, 404 without a profile.
 */

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConsentType } from '../../../../prisma/generated/prisma/enums';
import { SensitiveProfileService, isSensitiveProfileField } from './sensitive-profile.service';
import { CURRENT_CONSENT_VERSION } from './gdpr-consent';

const USER = 'user-1';
const DB_TIME = new Date('2026-11-29T12:00:00.123Z');

/** The raw queries: clock_timestamp() answers with DB_TIME, the row lock with one row. */
const rawQuery = (rows: unknown[] = [{ one: 1 }]) =>
  jest.fn(async (...args: [strings: readonly string[], ...values: unknown[]]) =>
    args[0].join('?').includes('clock_timestamp') ? [{ now: DB_TIME }] : rows
  );

function createPrisma() {
  const tx = {
    $queryRaw: rawQuery(),
    profile: {
      findUnique: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
    },
    consentRecord: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    ...tx,
    $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  return { prisma, tx };
}

const stored = (over: Record<string, unknown> = {}) => ({
  religion: null,
  religionVisible: false,
  politics: null,
  politicsVisible: false,
  ...over,
});

describe('SensitiveProfileService', () => {
  let h: ReturnType<typeof createPrisma>;
  let service: SensitiveProfileService;

  beforeEach(() => {
    h = createPrisma();
    h.tx.profile.findUnique.mockResolvedValue(stored());
    service = new SensitiveProfileService(h.prisma as never);
  });

  describe('set', () => {
    it('writes the consent record and the value in ONE transaction', async () => {
      const result = await service.set(USER, 'religion', {
        consent: true,
        value: 'AGNOSTIC',
        visible: true,
      });

      expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(h.tx.consentRecord.create).toHaveBeenCalledWith({
        data: {
          userId: USER,
          type: ConsentType.SENSITIVE_RELIGION,
          granted: true,
          version: CURRENT_CONSENT_VERSION,
          createdAt: result.consentedAt,
        },
      });
      expect(h.tx.profile.update).toHaveBeenCalledWith({
        where: { userId: USER },
        data: { religion: 'AGNOSTIC', religionVisible: true, hiddenFields: [] },
      });
      expect(result).toEqual({
        field: 'religion',
        value: 'AGNOSTIC',
        visible: true,
        consentedAt: expect.any(Date),
      });
    });

    it('stores politics with the politics consent type and columns', async () => {
      await service.set(USER, 'politics', { consent: true, value: 'CENTRE_LEFT' });

      expect(h.tx.consentRecord.create.mock.calls[0]![0].data.type).toBe(
        ConsentType.SENSITIVE_POLITICS
      );
      expect(h.tx.profile.update.mock.calls[0]![0].data).toEqual({
        politics: 'CENTRE_LEFT',
        politicsVisible: false,
        hiddenFields: ['politics'],
      });
    });

    it('is hidden by default (visible defaults to false)', async () => {
      const result = await service.set(USER, 'religion', { consent: true, value: 'HINDU' });
      expect(result.visible).toBe(false);
    });

    it('needs consent for PREFER_NOT_TO_SAY too (one rule for every value)', async () => {
      await expect(
        service.set(USER, 'religion', { consent: false as never, value: 'PREFER_NOT_TO_SAY' })
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.set(USER, 'politics', { consent: undefined as never, value: 'PREFER_NOT_TO_SAY' })
      ).rejects.toThrow(BadRequestException);
      expect(h.prisma.$transaction).not.toHaveBeenCalled();

      await service.set(USER, 'religion', { consent: true, value: 'PREFER_NOT_TO_SAY' });
      expect(h.tx.consentRecord.create).toHaveBeenCalledTimes(1);
    });

    it('rejects a value that belongs to the other field, without writing anything', async () => {
      await expect(service.set(USER, 'religion', { consent: true, value: 'LEFT' })).rejects.toThrow(
        BadRequestException
      );
      await expect(
        service.set(USER, 'politics', { consent: true, value: 'MUSLIM' })
      ).rejects.toThrow(BadRequestException);
      expect(h.prisma.$transaction).not.toHaveBeenCalled();
      expect(h.tx.consentRecord.create).not.toHaveBeenCalled();
    });

    it('is a 404 without a profile and writes no consent record', async () => {
      h.tx.$queryRaw.mockImplementation(rawQuery([]));

      await expect(
        service.set(USER, 'religion', { consent: true, value: 'AGNOSTIC' })
      ).rejects.toThrow(NotFoundException);
      expect(h.tx.consentRecord.create).not.toHaveBeenCalled();
      expect(h.tx.profile.update).not.toHaveBeenCalled();
    });

    it('stores nothing when the transaction fails (consent and value stay together)', async () => {
      h.tx.profile.update.mockRejectedValue(new Error('db down'));

      await expect(
        service.set(USER, 'religion', { consent: true, value: 'AGNOSTIC' })
      ).rejects.toThrow('db down');
      // both writes live inside the single transaction callback, so the DB rolls both back
      expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('withdraw', () => {
    it('records the withdrawal, clears the value and hides it, in ONE transaction', async () => {
      h.tx.profile.findUnique.mockResolvedValue(
        stored({ politics: 'LEFT', politicsVisible: true })
      );

      await service.withdraw(USER, 'politics');

      expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(h.tx.consentRecord.create).toHaveBeenCalledWith({
        data: {
          userId: USER,
          type: ConsentType.SENSITIVE_POLITICS,
          granted: false,
          version: CURRENT_CONSENT_VERSION,
          createdAt: expect.any(Date),
        },
      });
      expect(h.tx.profile.update).toHaveBeenCalledWith({
        where: { userId: USER },
        data: { politics: null, politicsVisible: false, hiddenFields: ['politics'] },
      });
    });

    it('is idempotent: nothing stored means no history row and no write', async () => {
      await service.withdraw(USER, 'religion');
      await service.withdraw(USER, 'religion');

      expect(h.tx.consentRecord.create).not.toHaveBeenCalled();
      expect(h.tx.profile.update).not.toHaveBeenCalled();
    });

    it('only touches its own field', async () => {
      h.tx.profile.findUnique.mockResolvedValue(stored({ religion: 'JEWISH' }));

      await service.withdraw(USER, 'politics');

      expect(h.tx.profile.update).not.toHaveBeenCalled();
    });

    it('is a 404 without a profile', async () => {
      h.tx.$queryRaw.mockImplementation(rawQuery([]));
      await expect(service.withdraw(USER, 'religion')).rejects.toThrow(NotFoundException);
      expect(h.tx.consentRecord.create).not.toHaveBeenCalled();
    });
  });

  describe('row lock and timestamps (concurrent PUT / DELETE)', () => {
    const lockSql = () => (h.tx.$queryRaw.mock.calls[0]![0] as readonly string[]).join('?');

    it('set takes the profile row lock FIRST, then reads, inserts the consent row and updates', async () => {
      await service.set(USER, 'religion', { consent: true, value: 'AGNOSTIC' });

      expect(lockSql()).toMatch(/FROM "profiles" WHERE "user_id" = \?::uuid FOR UPDATE/);
      expect(h.tx.$queryRaw.mock.calls[0]![1]).toBe(USER);
      const order = (fn: jest.Mock) => fn.mock.invocationCallOrder[0]!;
      expect(order(h.tx.$queryRaw)).toBeLessThan(order(h.tx.profile.findUnique));
      expect(order(h.tx.profile.findUnique)).toBeLessThan(order(h.tx.consentRecord.create));
      expect(order(h.tx.consentRecord.create)).toBeLessThan(order(h.tx.profile.update));
    });

    it('withdraw takes the profile row lock FIRST, then reads, inserts the consent row and updates', async () => {
      h.tx.profile.findUnique.mockResolvedValue(stored({ religion: 'JEWISH' }));

      await service.withdraw(USER, 'religion');

      expect(lockSql()).toContain('FOR UPDATE');
      const order = (fn: jest.Mock) => fn.mock.invocationCallOrder[0]!;
      expect(order(h.tx.$queryRaw)).toBeLessThan(order(h.tx.profile.findUnique));
      expect(order(h.tx.profile.findUnique)).toBeLessThan(order(h.tx.consentRecord.create));
      expect(order(h.tx.consentRecord.create)).toBeLessThan(order(h.tx.profile.update));
    });

    it('withdraw of nothing stored still locks (then writes nothing)', async () => {
      await service.withdraw(USER, 'politics');

      expect(h.tx.$queryRaw).toHaveBeenCalledTimes(1); // the lock only, no clock read
      expect(h.tx.consentRecord.create).not.toHaveBeenCalled();
    });

    it('set takes createdAt from SELECT clock_timestamp() AFTER the lock; grant and consentedAt equal it', async () => {
      const result = await service.set(USER, 'religion', { consent: true, value: 'AGNOSTIC' });

      const sql = (i: number) => (h.tx.$queryRaw.mock.calls[i]![0] as readonly string[]).join('?');
      expect(sql(0)).toContain('FOR UPDATE');
      expect(sql(1)).toContain('clock_timestamp()');
      expect(h.tx.$queryRaw).toHaveBeenCalledTimes(2);
      const calls = h.tx.$queryRaw.mock.invocationCallOrder;
      expect(calls[0]!).toBeLessThan(calls[1]!);
      expect(calls[1]!).toBeLessThan(h.tx.consentRecord.create.mock.invocationCallOrder[0]!);
      expect(h.tx.consentRecord.create.mock.calls[0]![0].data.createdAt).toBe(DB_TIME);
      expect(result.consentedAt).toBe(DB_TIME);
    });

    it('does not use the application clock for the consent timestamp', async () => {
      jest.useFakeTimers();
      try {
        jest.setSystemTime(new Date('2030-01-01T00:00:00.000Z')); // skewed app clock
        const result = await service.set(USER, 'religion', { consent: true, value: 'AGNOSTIC' });
        expect(result.consentedAt).toBe(DB_TIME);
      } finally {
        jest.useRealTimers();
      }
    });

    it('withdraw takes createdAt from the database clock, after the lock', async () => {
      h.tx.profile.findUnique.mockResolvedValue(stored({ religion: 'AGNOSTIC' }));

      await service.withdraw(USER, 'religion');

      const withdrawn = h.tx.consentRecord.create.mock.calls[0]![0].data;
      expect(withdrawn.granted).toBe(false);
      expect(withdrawn.createdAt).toBe(DB_TIME);
      expect((h.tx.$queryRaw.mock.calls[1]![0] as readonly string[]).join('?')).toContain(
        'clock_timestamp()'
      );
      const calls = h.tx.$queryRaw.mock.invocationCallOrder;
      expect(calls[0]!).toBeLessThan(calls[1]!);
    });
  });

  describe('hiddenFields stays in step with the visible flag (T-219)', () => {
    it('removes religion from hiddenFields when it is shared, keeping the other keys', async () => {
      h.tx.profile.findUnique.mockResolvedValue(
        stored({ hiddenFields: ['religion', 'politics', 'cannabis'] })
      );
      await service.set(USER, 'religion', { consent: true, value: 'AGNOSTIC', visible: true });
      expect(h.tx.profile.update).toHaveBeenCalledWith({
        where: { userId: USER },
        data: expect.objectContaining({ hiddenFields: ['politics', 'cannabis'] }),
      });
    });

    it('adds politics to hiddenFields when it is stored but not shared, once', async () => {
      h.tx.profile.findUnique.mockResolvedValue(stored({ hiddenFields: ['politics'] }));
      await service.set(USER, 'politics', { consent: true, value: 'CENTRE', visible: false });
      expect(h.tx.profile.update).toHaveBeenCalledWith({
        where: { userId: USER },
        data: expect.objectContaining({ hiddenFields: ['politics'] }),
      });
    });

    it('hides the field again when consent is withdrawn', async () => {
      h.tx.profile.findUnique.mockResolvedValue(
        stored({ religion: 'AGNOSTIC', religionVisible: true, hiddenFields: ['cannabis'] })
      );
      await service.withdraw(USER, 'religion');
      expect(h.tx.profile.update).toHaveBeenCalledWith({
        where: { userId: USER },
        data: expect.objectContaining({ hiddenFields: ['cannabis', 'religion'] }),
      });
    });
  });

  it('isSensitiveProfileField only knows religion and politics', () => {
    expect(isSensitiveProfileField('religion')).toBe(true);
    expect(isSensitiveProfileField('politics')).toBe(true);
    expect(isSensitiveProfileField('starSign')).toBe(false);
    expect(isSensitiveProfileField('__proto__')).toBe(false);
  });
});
