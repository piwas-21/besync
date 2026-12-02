/**
 * Saved filter settings and the Premium tiers (T-228, AC-S3, AC-S5): a caller without Premium
 * keeps saved Premium values, can switch them off, and cannot set new ones through the API.
 */

import { ForbiddenException } from '@nestjs/common';
import { DiscoveryFilterSettingsService } from './discovery-filter-settings.service';
import { PREMIUM_FILTER_KEYS } from '../config/filter-tiers';
import type { DiscoveryFeedQuery } from '../dto/discovery-filters.dto';

const mockPrisma = {
  profile: { findUnique: jest.fn() },
  discoveryFilterSettings: { findUnique: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
  $transaction: jest.fn(),
};
const migration = {
  ensureMigrated: jest.fn(),
  noticePending: jest.fn(),
  acknowledgeNotice: jest.fn(),
};

// Answered and shown everything: the fairness rule drops nothing
const VIEWER = {
  dateOfBirth: new Date(1994, 0, 1),
  latitude: 52,
  longitude: 5,
  heightCm: 175,
  datingMode: 'LONG_TERM',
  languages: ['nl'],
  kidsWants: 'WANTS',
  smoking: 'NEVER',
  interests: ['hiking'],
  educationLevel: 'BACHELORS',
  exercise: 'ACTIVE',
  drinking: 'SOCIALLY',
  kidsHas: 'NONE',
  lookingFor: ['kindness'],
  starSign: 'LEO',
  cannabis: 'NEVER',
  hiddenFields: [],
  photos: [],
  user: { photoVerified: false },
};

/** A row saved while the person had Premium. */
const PAUSED_ROW = {
  filters: { smoking: ['NEVER'], minHeightCm: 180, interests: ['hiking'], languages: ['nl'] },
  dealbreakers: ['smoking', 'languages'],
  runOut: false,
  updatedAt: new Date(2026, 4, 1),
};

describe('DiscoveryFilterSettingsService and the Premium tiers (T-228)', () => {
  let service: DiscoveryFilterSettingsService;
  const stored = (row: unknown) =>
    mockPrisma.discoveryFilterSettings.findUnique.mockResolvedValue(row);
  const upserted = () => mockPrisma.discoveryFilterSettings.upsert.mock.calls.at(-1)[0];

  beforeEach(() => {
    jest.resetAllMocks();
    migration.ensureMigrated.mockResolvedValue(undefined);
    migration.noticePending.mockResolvedValue(false);
    mockPrisma.profile.findUnique.mockResolvedValue(VIEWER);
    mockPrisma.discoveryFilterSettings.upsert.mockResolvedValue({ updatedAt: new Date() });
    stored(null);
    mockPrisma.$transaction.mockImplementation((work: (db: unknown) => unknown) =>
      work(mockPrisma)
    );
    service = new DiscoveryFilterSettingsService(mockPrisma as never, migration as never);
  });

  describe('concurrent saves and the fairness rule on kept values', () => {
    it('reads and writes in one Serializable transaction', async () => {
      stored(PAUSED_ROW);
      await service.save('me', { minAge: 30 }, false);
      expect(mockPrisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: 'Serializable',
      });
      await service.reset('me', false);
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(2);
    });

    it('retries once with fresh data when another device wrote in between', async () => {
      mockPrisma.$transaction
        .mockRejectedValueOnce(Object.assign(new Error('conflict'), { code: 'P2034' }))
        .mockImplementation((work: (db: unknown) => unknown) => work(mockPrisma));
      stored(PAUSED_ROW);
      await service.save('me', { minAge: 30 }, false);
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(2);
      expect(mockPrisma.discoveryFilterSettings.upsert).toHaveBeenCalledTimes(1);
    });

    it('retries when the conflict is raised by a write inside the transaction', async () => {
      stored(PAUSED_ROW);
      mockPrisma.discoveryFilterSettings.upsert
        .mockRejectedValueOnce(Object.assign(new Error('conflict'), { code: 'P2034' }))
        .mockResolvedValue({ updatedAt: new Date() });
      const saved = await service.save('me', { minAge: 30 }, false);
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(2);
      expect(mockPrisma.discoveryFilterSettings.findUnique).toHaveBeenCalledTimes(2);
      expect(saved.filters.minAge).toBe(30);
    });

    it('does not retry other errors', async () => {
      mockPrisma.$transaction.mockRejectedValue(new Error('db down'));
      await expect(service.save('me', { minAge: 30 }, false)).rejects.toThrow('db down');
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('drops a kept Premium value and its dealbreaker once the viewer hides that field', async () => {
      stored({ ...PAUSED_ROW, filters: { ...PAUSED_ROW.filters, smoking: ['NEVER'] } });
      mockPrisma.profile.findUnique.mockResolvedValue({ ...VIEWER, hiddenFields: ['smoking'] });
      await service.save('me', { minAge: 30 }, false);
      expect(upserted().update.filters.smoking).toBeUndefined();
      expect(upserted().update.dealbreakers).not.toContain('smoking');
    });
  });

  const refusal = async (body: DiscoveryFeedQuery) => {
    const error = await service.save('me', body, false).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ForbiddenException);
    expect(mockPrisma.discoveryFilterSettings.upsert).not.toHaveBeenCalled();
    return (error as ForbiddenException).getResponse() as Record<string, unknown>;
  };

  describe('GET shape (AC-S5)', () => {
    it('returns the Premium key list, premium and paused for a free caller with saved values', async () => {
      stored(PAUSED_ROW);
      const r = await service.get('me', false);
      expect(r.premiumKeys).toEqual([...PREMIUM_FILTER_KEYS]);
      expect(r.premium).toBe(false);
      expect(r.paused).toEqual(['height', 'smoking', 'interests']);
      expect(r.filters).toEqual(PAUSED_ROW.filters); // stored values are returned, paused or not
      expect(r.dealbreakers).toEqual(['smoking', 'languages']);
    });

    it('a Premium caller has nothing paused', async () => {
      stored(PAUSED_ROW);
      const r = await service.get('me', true);
      expect(r.premium).toBe(true);
      expect(r.paused).toEqual([]);
      expect(r.premiumKeys).toEqual([...PREMIUM_FILTER_KEYS]);
    });

    it('a free caller with no saved row has an empty paused list', async () => {
      const r = await service.get('me', false);
      expect(r.paused).toEqual([]);
      expect(r.premiumKeys.length).toBeGreaterThan(0);
    });

    it('counts a paused dealbreaker on a key whose value was cleared elsewhere', async () => {
      stored({ filters: {}, dealbreakers: ['starSign'], runOut: false, updatedAt: new Date() });
      expect((await service.get('me', false)).paused).toEqual(['starSign']);
    });
  });

  describe('PUT from a free caller (AC-S3)', () => {
    it('absent Premium keys keep the stored value and dealbreaker (the app strips them)', async () => {
      stored(PAUSED_ROW);
      const r = await service.save('me', { languages: ['nl'], dealbreakers: ['languages'] }, false);
      expect(upserted().update.filters).toEqual({
        languages: ['nl'],
        smoking: ['NEVER'],
        minHeightCm: 180,
        interests: ['hiking'],
      });
      expect(upserted().update.dealbreakers).toEqual(['languages', 'smoking']);
      expect(r.paused).toEqual(['height', 'smoking', 'interests']);
    });

    it('an empty body keeps every paused value', async () => {
      stored(PAUSED_ROW);
      await service.save('me', {}, false);
      expect(upserted().update.filters).toMatchObject({ smoking: ['NEVER'], minHeightCm: 180 });
      expect(upserted().update.dealbreakers).toEqual(['smoking']);
    });

    it('ANY clears a list key, with its dealbreaker', async () => {
      stored(PAUSED_ROW);
      await service.save('me', { smoking: ['ANY'], dealbreakers: ['languages'] }, false);
      expect(upserted().update.filters).toEqual({
        minHeightCm: 180,
        interests: ['hiking'],
      });
      expect(upserted().update.dealbreakers).toEqual([]);
    });

    it('`clear` removes height (it has no ANY form), min and max', async () => {
      stored({ ...PAUSED_ROW, filters: { ...PAUSED_ROW.filters, maxHeightCm: 200 } });
      await service.save('me', { clear: ['height'] }, false);
      const filters = upserted().update.filters;
      expect(filters.minHeightCm).toBeUndefined();
      expect(filters.maxHeightCm).toBeUndefined();
      expect(filters.smoking).toEqual(['NEVER']); // the others stay
    });

    it('accepts a value equal to the stored one (an old pending sync), in any order', async () => {
      stored({ ...PAUSED_ROW, filters: { ...PAUSED_ROW.filters, interests: ['hiking', 'yoga'] } });
      await expect(
        service.save(
          'me',
          {
            smoking: ['NEVER'],
            minHeightCm: 180,
            interests: ['yoga', 'hiking'],
            dealbreakers: ['smoking'],
          },
          false
        )
      ).resolves.toBeDefined();
      expect(upserted().update.filters.interests).toEqual(['hiking', 'yoga']);
      expect(upserted().update.dealbreakers).toEqual(['smoking']);
    });

    it('does not let a stale body keep a cleared key through the equal-value path', async () => {
      stored(PAUSED_ROW);
      await service.save('me', { smoking: ['NEVER'], clear: ['smoking'] }, false);
      expect(upserted().update.filters.smoking).toBeUndefined();
    });

    it('keeps the cap of 3: paused Premium dealbreakers keep their slots, the body fills the rest', async () => {
      stored({
        filters: { smoking: ['NEVER'], minHeightCm: 180, interests: ['hiking'] },
        dealbreakers: ['smoking', 'height', 'interests'],
        runOut: false,
        updatedAt: new Date(),
      });
      await service.save(
        'me',
        { languages: ['nl'], kids: ['NONE'], dealbreakers: ['languages', 'kids'] },
        false
      );
      expect(upserted().update.dealbreakers).toEqual(['height', 'smoking', 'interests']);
    });

    it('lists the body dealbreakers first when a slot is left', async () => {
      stored({
        filters: { minHeightCm: 180 },
        dealbreakers: ['height'],
        runOut: false,
        updatedAt: new Date(),
      });
      await service.save(
        'me',
        { languages: ['nl'], kids: ['NONE'], dealbreakers: ['languages', 'kids'] },
        false
      );
      expect(upserted().update.dealbreakers).toEqual(['languages', 'kids', 'height']);
    });

    describe('a save that fills all three Basic slots (PR 20 review)', () => {
      const FULL = {
        languages: ['nl'],
        intentions: ['LONG_TERM'],
        familyPlans: ['WANTS'],
        dealbreakers: ['languages', 'intentions', 'familyPlans'],
      } as unknown as DiscoveryFeedQuery;
      const row = {
        filters: { minHeightCm: 180 },
        dealbreakers: ['height'],
        runOut: false,
        updatedAt: new Date(2026, 4, 1),
      };

      it('lapse: the paused dealbreaker and its value survive, at most 3 are stored', async () => {
        stored(row);
        await service.save('me', FULL, false);
        const saved = upserted().update;
        expect(saved.dealbreakers).toEqual(['languages', 'intentions', 'height']);
        expect(saved.dealbreakers).toHaveLength(3);
        expect(saved.filters.minHeightCm).toBe(180);
      });

      it('renewal: the strict setting is back for a Premium caller', async () => {
        stored(row);
        await service.save('me', FULL, false);
        const { dealbreakers, filters } = upserted().update;
        stored({ filters, dealbreakers, runOut: false, updatedAt: new Date() });
        const premium = await service.get('me', true);
        expect(premium.dealbreakers).toContain('height');
        expect(premium.filters.minHeightCm).toBe(180);
        expect(premium.paused).toEqual([]);
      });

      it('`clear` frees the slot on purpose', async () => {
        stored(row);
        await service.save('me', { ...FULL, clear: ['height'] } as DiscoveryFeedQuery, false);
        const saved = upserted().update;
        expect(saved.dealbreakers).toEqual(['languages', 'intentions', 'familyPlans']);
        expect(saved.filters.minHeightCm).toBeUndefined();
      });
    });

    describe('bypass attempts are 403 PREMIUM_FILTER_REQUIRED', () => {
      it.each([
        ['a new list value', { smoking: ['NEVER'] }, ['smoking']],
        ['a new height', { minHeightCm: 170 }, ['height']],
        ['a max height', { maxHeightCm: 190 }, ['height']],
        ['a changed value', { smoking: ['SOMETIMES'] }, ['smoking']],
        [
          'a new dealbreaker with its value',
          { drinking: ['NEVER'], dealbreakers: ['drinking'] },
          ['drinking'],
        ],
        [
          'a dealbreaker on a key without a stored value',
          { dealbreakers: ['starSign'] },
          ['starSign'],
        ],
        [
          'several Premium keys at once',
          { cannabis: ['NEVER'], education: ['BACHELORS'], lookingFor: ['kindness'] },
          ['lookingFor', 'education', 'cannabis'],
        ],
      ])('%s', async (_name, body, keys) => {
        stored(null);
        const response = await refusal(body as DiscoveryFeedQuery);
        expect(response).toMatchObject({
          statusCode: 403,
          error: 'Forbidden',
          message: 'Premium is required for these filters',
          code: 'PREMIUM_FILTER_REQUIRED',
        });
        expect(response.keys).toEqual(keys);
      });

      it('a changed value over a stored one, even a narrower one', async () => {
        stored(PAUSED_ROW);
        expect((await refusal({ interests: ['hiking', 'yoga'] })).keys).toEqual(['interests']);
        expect((await refusal({ minHeightCm: 181 })).keys).toEqual(['height']);
      });

      it('a free value in the same body does not hide a Premium one', async () => {
        const response = await refusal({ languages: ['nl'], smoking: ['NEVER'] });
        expect(response.keys).toEqual(['smoking']);
      });

      it('ANY on one key does not allow a value on another', async () => {
        expect((await refusal({ smoking: ['ANY'], drinking: ['NEVER'] })).keys).toEqual([
          'drinking',
        ]);
      });
    });

    it('a body with only free filters saves as before', async () => {
      const r = await service.save(
        'me',
        { languages: ['nl'], kids: ['NONE'], dealbreakers: ['kids'], runOut: true },
        false
      );
      expect(r).toMatchObject({ dealbreakers: ['kids'], runOut: true, premium: false, paused: [] });
    });

    it('is not fooled by a free dealbreaker key sent with a Premium value for the same field', async () => {
      const response = await refusal({ smoking: ['NEVER'], dealbreakers: ['languages'] });
      expect(response.keys).toEqual(['smoking']);
    });
  });

  describe('PUT from a Premium caller', () => {
    it('is unrestricted: sets values and dealbreakers on Premium keys and does not read the stored row', async () => {
      const r = await service.save(
        'me',
        { smoking: ['NEVER'], minHeightCm: 180, dealbreakers: ['smoking', 'height'] },
        true
      );
      expect(upserted().update.filters).toEqual({ smoking: ['NEVER'], minHeightCm: 180 });
      expect(upserted().update.dealbreakers).toEqual(['smoking', 'height']);
      expect(r.premium).toBe(true);
      expect(r.paused).toEqual([]);
      expect(mockPrisma.discoveryFilterSettings.findUnique).not.toHaveBeenCalled();
    });

    it('absent keys are removed (replace semantics are unchanged)', async () => {
      await service.save('me', { languages: ['nl'] }, true);
      expect(upserted().update.filters).toEqual({ languages: ['nl'] });
    });

    it('`clear` also works for a Premium caller', async () => {
      await service.save('me', { smoking: ['NEVER'], languages: ['nl'], clear: ['smoking'] }, true);
      expect(upserted().update.filters).toEqual({ languages: ['nl'] });
    });
  });

  describe('lapsed Premium keeps its values (AC-S3)', () => {
    it('a lapsed user saving a free change keeps every Premium value', async () => {
      stored(PAUSED_ROW);
      await service.save('me', { minAge: 30, maxAge: 40 }, false);
      expect(upserted().update.filters).toMatchObject({
        minAge: 30,
        maxAge: 40,
        smoking: ['NEVER'],
        minHeightCm: 180,
        interests: ['hiking'],
      });
    });

    it('the same values apply again as soon as the caller is Premium (GET)', async () => {
      stored(PAUSED_ROW);
      expect((await service.get('me', false)).paused).toContain('smoking');
      expect((await service.get('me', true)).paused).toEqual([]);
      expect((await service.get('me', true)).filters.smoking).toEqual(['NEVER']);
    });
  });

  describe('reset', () => {
    it('a Premium caller resets everything (the row is deleted)', async () => {
      const r = await service.reset('me', true);
      expect(mockPrisma.discoveryFilterSettings.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'me' },
      });
      expect(r).toMatchObject({ filters: {}, dealbreakers: [], premium: true, paused: [] });
      expect(r.premiumKeys).toEqual([...PREMIUM_FILTER_KEYS]);
    });

    it('a free caller with no Premium values deletes the row', async () => {
      stored({
        filters: { languages: ['nl'] },
        dealbreakers: ['languages'],
        runOut: true,
        updatedAt: new Date(),
      });
      const r = await service.reset('me', false);
      expect(mockPrisma.discoveryFilterSettings.deleteMany).toHaveBeenCalled();
      expect(r).toMatchObject({ filters: {}, paused: [], premium: false });
    });

    it('a free caller keeps the paused Premium values and dealbreakers', async () => {
      stored(PAUSED_ROW);
      const r = await service.reset('me', false);
      expect(mockPrisma.discoveryFilterSettings.deleteMany).not.toHaveBeenCalled();
      expect(upserted().update.filters).toEqual({
        minHeightCm: 180,
        smoking: ['NEVER'],
        interests: ['hiking'],
      });
      expect(upserted().update.dealbreakers).toEqual(['smoking']);
      expect(upserted().update.runOut).toBe(false);
      expect(r.paused).toEqual(['height', 'smoking', 'interests']);
    });
  });
});
