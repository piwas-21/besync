import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isDevAutoApproveEnabled, persistVerifiedPhoto } from './soul-verification.store';

const config = (flag?: string) =>
  ({
    get: (key: string) => (key === 'VERIFICATION_DEV_AUTO_APPROVE' ? flag : undefined),
  }) as unknown as ConfigService;
const logger = { error: jest.fn() } as unknown as Logger;

describe('soul-verification store helpers', () => {
  const env = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = env;
    jest.clearAllMocks();
  });

  it('dev auto-approve is off unless the flag is "true"', () => {
    expect(isDevAutoApproveEnabled(config(undefined), logger)).toBe(false);
    expect(isDevAutoApproveEnabled(config('false'), logger)).toBe(false);
  });

  it('dev auto-approve is honoured outside production', () => {
    process.env.NODE_ENV = 'test';
    expect(isDevAutoApproveEnabled(config('TRUE'), logger)).toBe(true);
  });

  it('dev auto-approve is ignored (and logged) in production', () => {
    process.env.NODE_ENV = 'production';
    expect(isDevAutoApproveEnabled(config('true'), logger)).toBe(false);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  describe('persistVerifiedPhoto', () => {
    const prismaWith = (leadId: string | null) => {
      const tx = {
        photo: { findFirst: jest.fn().mockResolvedValue(leadId ? { id: leadId, url: 'u' } : null) },
        user: { update: jest.fn() },
      };
      return { tx, prisma: { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) } as never };
    };

    it('writes nothing when the compared photo is no longer the lead', async () => {
      const { tx, prisma } = prismaWith('other');
      expect(await persistVerifiedPhoto(prisma, 'u', 'compared')).toBe(false);
      expect(tx.user.update).not.toHaveBeenCalled();
    });

    it('pins the verification to the compared photo when it is still the lead', async () => {
      const { tx, prisma } = prismaWith('compared');
      expect(await persistVerifiedPhoto(prisma, 'u', 'compared')).toBe(true);
      expect(tx.user.update).toHaveBeenCalledWith({
        where: { id: 'u' },
        data: { photoVerified: true, photoVerifiedPhotoId: 'compared' },
      });
    });
  });
});
