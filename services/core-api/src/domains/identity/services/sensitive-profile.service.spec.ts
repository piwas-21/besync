/**
 * SensitiveProfileService (T-114): consent + value in ONE transaction, withdraw erases,
 * PREFER_NOT_TO_SAY needs consent too, idempotent withdraw, 404 without a profile.
 */

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConsentType } from '../../../../prisma/generated/prisma/enums';
import { SensitiveProfileService, isSensitiveProfileField } from './sensitive-profile.service';
import { CURRENT_CONSENT_VERSION } from './gdpr-consent';

const USER = 'user-1';

function createPrisma() {
  const tx = {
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
        data: { religion: 'AGNOSTIC', religionVisible: true },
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
      h.tx.profile.findUnique.mockResolvedValue(null);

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
        },
      });
      expect(h.tx.profile.update).toHaveBeenCalledWith({
        where: { userId: USER },
        data: { politics: null, politicsVisible: false },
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
      h.tx.profile.findUnique.mockResolvedValue(null);
      await expect(service.withdraw(USER, 'religion')).rejects.toThrow(NotFoundException);
    });
  });

  it('isSensitiveProfileField only knows religion and politics', () => {
    expect(isSensitiveProfileField('religion')).toBe(true);
    expect(isSensitiveProfileField('politics')).toBe(true);
    expect(isSensitiveProfileField('starSign')).toBe(false);
    expect(isSensitiveProfileField('__proto__')).toBe(false);
  });
});
