/**
 * Profile data v2 (T-206): cannabis, favoriteInterest, values, causes.
 * DTO validation (same pipe settings as main.ts), service writes, public details and options.
 */

import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { toPublicProfileDetails } from './dto/public-profile-details';
import { ProfileService } from './services/profile.service';
import { buildProfileOptions } from './constants/profile-options.response';
import {
  CAUSE_KEYS,
  INTEREST_KEYS,
  PROFILE_LIMITS,
  VALUES_KEYS,
} from './constants/profile-options';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

async function messagesFor(body: unknown): Promise<string[]> {
  try {
    await pipe.transform(body, { type: 'body', metatype: UpdateProfileDto });
    return [];
  } catch (error) {
    if (error instanceof BadRequestException) {
      const response = error.getResponse() as { message: string | string[] };
      return Array.isArray(response.message) ? response.message : [response.message];
    }
    throw error;
  }
}

describe('profile data v2 keys', () => {
  it('has 12 keys per list, unique and lower_snake_case', () => {
    for (const list of [VALUES_KEYS, CAUSE_KEYS]) {
      expect(list).toHaveLength(12);
      expect(new Set(list).size).toBe(list.length);
      for (const key of list) expect(key).toMatch(/^[a-z]+(_[a-z]+)*$/);
    }
    expect(PROFILE_LIMITS.values).toBe(3);
    expect(PROFILE_LIMITS.causes).toBe(3);
  });

  it('is served by GET /profiles/options', () => {
    const options = buildProfileOptions();
    expect(options.enums.cannabis).toEqual(['NEVER', 'SOCIALLY', 'REGULARLY', 'TRYING_TO_QUIT']);
    expect(options.values).toEqual([...VALUES_KEYS]);
    expect(options.causes).toEqual([...CAUSE_KEYS]);
    expect(options.limits.values).toBe(3);
    expect(options.limits.causes).toBe(3);
  });
});

describe('UpdateProfileDto - profile data v2', () => {
  it('accepts valid values', async () => {
    expect(
      await messagesFor({
        cannabis: 'NEVER',
        favoriteInterest: INTEREST_KEYS[0],
        values: ['kindness', 'honesty', 'humour'],
        causes: ['environment', 'refugees'],
      })
    ).toEqual([]);
  });

  it('accepts null and [] to clear', async () => {
    expect(
      await messagesFor({ cannabis: null, favoriteInterest: null, values: null, causes: [] })
    ).toEqual([]);
  });

  it('rejects an unknown cannabis value', async () => {
    expect((await messagesFor({ cannabis: 'DAILY' })).join(' ')).toMatch(/cannabis/);
  });

  it('rejects an unknown favoriteInterest key', async () => {
    expect((await messagesFor({ favoriteInterest: 'knitting' })).join(' ')).toMatch(
      /favoriteInterest/
    );
  });

  it.each(['values', 'causes'] as const)('rejects more than 3 %s', async (field) => {
    const keys = field === 'values' ? VALUES_KEYS : CAUSE_KEYS;
    const messages = await messagesFor({ [field]: keys.slice(0, 4) });
    expect(messages.join(' ')).toMatch(new RegExp(`${field} must contain no more than 3`));
  });

  it.each(['values', 'causes'] as const)('rejects duplicate and unknown %s', async (field) => {
    const keys = field === 'values' ? VALUES_KEYS : CAUSE_KEYS;
    expect((await messagesFor({ [field]: [keys[0], keys[0]] })).length).toBeGreaterThan(0);
    expect((await messagesFor({ [field]: ['nope'] })).length).toBeGreaterThan(0);
  });

  it('rejects a wrong type without coercing it', async () => {
    expect((await messagesFor({ favoriteInterest: 5 })).length).toBeGreaterThan(0);
    expect((await messagesFor({ values: 'kindness' })).length).toBeGreaterThan(0);
  });
});

describe('ProfileService.update - profile data v2', () => {
  const OWNER = 'user-123';
  let prisma: {
    profile: { findUnique: jest.Mock; update: jest.Mock };
    $queryRaw: jest.Mock;
    $transaction: jest.Mock;
  };
  let service: ProfileService;

  beforeEach(() => {
    prisma = {
      profile: { findUnique: jest.fn(), update: jest.fn() },
      $queryRaw: jest.fn().mockResolvedValue([]),
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma));
    prisma.profile.update.mockResolvedValue({ id: 'p1', dateOfBirth: new Date('1995-05-15') });
    service = new ProfileService(prisma as never, {} as never, {} as never);
  });

  const run = async (existing: Record<string, unknown>, dto: Record<string, unknown>) => {
    prisma.profile.update.mockClear();
    prisma.profile.findUnique.mockResolvedValue({ id: 'p1', userId: OWNER, ...existing });
    await service.update(OWNER, dto as never);
    return (prisma.profile.update.mock.calls[0]![0] as { data: Record<string, unknown> }).data;
  };

  it('writes cannabis, values and causes (null clears lists to [])', async () => {
    const data = await run({}, { cannabis: 'SOCIALLY', values: ['kindness'], causes: null });
    expect(data).toEqual({ cannabis: 'SOCIALLY', values: ['kindness'], causes: [] });
  });

  it('accepts a favorite that is in the stored interests', async () => {
    const data = await run({ interests: ['hiking', 'cooking'] }, { favoriteInterest: 'cooking' });
    expect(data).toEqual({ favoriteInterest: 'cooking' });
  });

  it('accepts a favorite that is in the interests sent in the same request', async () => {
    const data = await run(
      { interests: ['hiking'] },
      { interests: ['cooking', 'yoga'], favoriteInterest: 'yoga' }
    );
    expect(data).toEqual({ interests: ['cooking', 'yoga'], favoriteInterest: 'yoga' });
  });

  it('rejects a favorite that is not among the interests and writes nothing', async () => {
    prisma.profile.findUnique.mockResolvedValue({ id: 'p1', userId: OWNER, interests: ['hiking'] });
    await expect(service.update(OWNER, { favoriteInterest: 'cooking' } as never)).rejects.toThrow(
      BadRequestException
    );
    await expect(
      service.update(OWNER, { interests: ['yoga'], favoriteInterest: 'hiking' } as never)
    ).rejects.toThrow(BadRequestException);
    expect(prisma.profile.update).not.toHaveBeenCalled();
  });

  it('rejects a favorite when the profile has no interests', async () => {
    prisma.profile.findUnique.mockResolvedValue({ id: 'p1', userId: OWNER, interests: [] });
    await expect(service.update(OWNER, { favoriteInterest: 'hiking' } as never)).rejects.toThrow(
      BadRequestException
    );
  });

  it('clears a null favorite without needing interests', async () => {
    const data = await run({ interests: [] }, { favoriteInterest: null });
    expect(data).toEqual({ favoriteInterest: null });
  });

  it('clears the stored favorite when its interest is removed', async () => {
    const data = await run(
      { interests: ['hiking', 'cooking'], favoriteInterest: 'cooking' },
      { interests: ['hiking'] }
    );
    expect(data).toEqual({ interests: ['hiking'], favoriteInterest: null });
    const cleared = await run(
      { interests: ['hiking'], favoriteInterest: 'hiking' },
      { interests: null }
    );
    expect(cleared.favoriteInterest).toBeNull();
  });

  it('keeps the favorite when its interest stays or interests are untouched', async () => {
    const kept = await run(
      { interests: ['hiking', 'cooking'], favoriteInterest: 'cooking' },
      { interests: ['cooking'] }
    );
    expect(kept).not.toHaveProperty('favoriteInterest');
    const untouched = await run(
      { interests: ['hiking'], favoriteInterest: 'hiking' },
      { bio: 'x' }
    );
    expect(untouched).toEqual({ bio: 'x' });
  });
});

describe('ProfileService.update - favorite interest is atomic (T-214)', () => {
  const OWNER = 'user-123';
  const setup = () => {
    const order: string[] = [];
    const prisma = {
      profile: { findUnique: jest.fn(), update: jest.fn() },
      $queryRaw: jest.fn(async () => {
        order.push('lock');
        return [];
      }),
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma));
    prisma.profile.update.mockImplementation(async () => {
      order.push('write');
      return { id: 'p1', dateOfBirth: new Date('1995-05-15') };
    });
    return {
      prisma,
      order,
      service: new ProfileService(prisma as never, {} as never, {} as never),
    };
  };

  it('locks the profile row and re-reads inside the transaction before it writes', async () => {
    const { prisma, order, service } = setup();
    prisma.profile.findUnique.mockImplementation(async () => {
      order.push('read');
      return { id: 'p1', userId: OWNER, interests: ['hiking', 'cooking'], favoriteInterest: null };
    });
    await service.update(OWNER, { favoriteInterest: 'cooking' } as never);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    // the first read is the existence check, the rest happen after the lock
    expect(order.slice(order.indexOf('lock'))).toEqual(['lock', 'read', 'write']);
  });

  it('refuses a favorite whose interest a concurrent request removed meanwhile', async () => {
    const { prisma, service } = setup();
    // the early read still sees cooking; by the time the lock is held it is gone
    prisma.profile.findUnique
      .mockResolvedValueOnce({ id: 'p1', userId: OWNER, interests: ['hiking', 'cooking'] })
      .mockResolvedValueOnce({ interests: ['hiking'], favoriteInterest: null });
    await expect(service.update(OWNER, { favoriteInterest: 'cooking' } as never)).rejects.toThrow(
      /one of your interests/
    );
    expect(prisma.profile.update).not.toHaveBeenCalled();
  });

  it('clears a stored favorite that a concurrent request just made stale', async () => {
    const { prisma, service } = setup();
    prisma.profile.findUnique
      .mockResolvedValueOnce({
        id: 'p1',
        userId: OWNER,
        interests: ['hiking'],
        favoriteInterest: 'hiking',
      })
      .mockResolvedValueOnce({ interests: ['hiking'], favoriteInterest: 'hiking' });
    await service.update(OWNER, { interests: ['yoga'] } as never);
    const data = (prisma.profile.update.mock.calls[0]![0] as { data: Record<string, unknown> })
      .data;
    expect(data).toEqual({ interests: ['yoga'], favoriteInterest: null });
  });

  it('skips the transaction for a request that touches neither interests nor favorite', async () => {
    const { prisma, service } = setup();
    prisma.profile.findUnique.mockResolvedValue({ id: 'p1', userId: OWNER, interests: [] });
    await service.update(OWNER, { bio: 'hello' } as never);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('toPublicProfileDetails - profile data v2', () => {
  it('shows set fields and omits unset ones', () => {
    expect(
      toPublicProfileDetails({
        cannabis: 'NEVER',
        interests: ['hiking', 'cooking'],
        favoriteInterest: 'cooking',
        values: ['kindness'],
        causes: ['environment'],
      })
    ).toEqual({
      cannabis: 'NEVER',
      interests: ['hiking', 'cooking'],
      favoriteInterest: 'cooking',
      values: ['kindness'],
      causes: ['environment'],
    });
    expect(
      toPublicProfileDetails({ cannabis: null, favoriteInterest: null, values: [], causes: [] })
    ).toEqual({});
  });

  it('never shows a favorite that is not among the shown interests', () => {
    expect(toPublicProfileDetails({ interests: ['hiking'], favoriteInterest: 'cooking' })).toEqual({
      interests: ['hiking'],
    });
    expect(toPublicProfileDetails({ favoriteInterest: 'cooking' })).toEqual({});
  });
});
