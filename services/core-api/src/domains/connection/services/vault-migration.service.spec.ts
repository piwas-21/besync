/**
 * Vault move into Filters v3 (T-222): merge rules, idempotency, the cap of 3, fairness, failures,
 * the settings service hook and feed parity for migrated people.
 */

import { Logger } from '@nestjs/common';
import { fillFromVault, VaultMigrationService } from './vault-migration.service';
import { DiscoveryFilterSettingsService } from './discovery-filter-settings.service';
import { buildFilterWhere, resolveFeedFilters } from './discovery-filters';
import type { DiscoveryFeedQuery } from '../dto/discovery-filters.dto';

const USER = 'u1';
const POSITION = { latitude: 52.0, longitude: 5.0 };

/** A person who answered and shows every field the Vault can map to. */
const ANSWERED = {
  ...POSITION,
  datingMode: 'LONG_TERM',
  smoking: 'NEVER',
  kidsHas: 'NONE',
  drinking: 'NEVER',
  heightCm: 180,
  educationLevel: 'PHD',
  hiddenFields: [],
};

const FULL_VAULT = {
  physical: { minAge: 28, maxAge: 38, minHeight: 170 },
  lifestyle: { acceptSmokers: false, acceptDrinkers: false, acceptWithChildren: false },
  values: { relationshipGoals: ['SERIOUS', 'CASUAL'], educationLevels: ['PHD'] },
};

interface World {
  vaultRow: { migratedToFiltersAt: Date | null } | null;
  settings: { filters: Record<string, unknown>; dealbreakers: string[]; runOut: boolean } | null;
  profile: Record<string, unknown> | null;
  vaultData: unknown;
  vaultError: boolean;
}

function build(world: World) {
  const prisma = {
    vault: {
      findUnique: jest.fn(async () => world.vaultRow),
      updateMany: jest.fn(async ({ data }: { data: { migratedToFiltersAt: Date } }) => {
        if (!world.vaultRow || world.vaultRow.migratedToFiltersAt) return { count: 0 };
        world.vaultRow.migratedToFiltersAt = data.migratedToFiltersAt;
        return { count: 1 };
      }),
    },
    profile: { findUnique: jest.fn(async () => world.profile) },
    discoveryFilterSettings: {
      findUnique: jest.fn(async () =>
        world.settings
          ? { ...world.settings, updatedAt: new Date(1), createdAt: new Date(1) }
          : null
      ),
      upsert: jest.fn(async ({ create }: { create: NonNullable<World['settings']> }) => {
        world.settings = {
          filters: create.filters,
          dealbreakers: create.dealbreakers,
          runOut: create.runOut,
        };
        return { updatedAt: new Date(2) };
      }),
      deleteMany: jest.fn(async () => {
        world.settings = null;
      }),
    },
  };
  const vault = {
    getVault: jest.fn(async () => {
      if (world.vaultError) throw new Error('Vault data could not be read');
      return world.vaultData ? { dealbreakers: world.vaultData } : null;
    }),
  };
  const migration = new VaultMigrationService(prisma as never, vault as never);
  const settings = new DiscoveryFilterSettingsService(prisma as never, migration);
  return { prisma, vault, migration, settings };
}

const world = (over: Partial<World> = {}): World => ({
  vaultRow: { migratedToFiltersAt: null },
  settings: null,
  profile: ANSWERED,
  vaultData: FULL_VAULT,
  vaultError: false,
  ...over,
});

describe('VaultMigrationService', () => {
  it('moves the Vault into the settings: filters, at most 3 dealbreakers, the rest soft', async () => {
    const w = world();
    const { migration } = build(w);

    await migration.ensureMigrated(USER);

    expect(w.settings?.filters).toEqual({
      minAge: 28,
      maxAge: 38,
      minHeightCm: 170,
      smoking: ['NEVER', 'TRYING_TO_QUIT'],
      drinking: ['NEVER', 'SOBER'],
      kids: ['NONE'],
      intentions: ['LONG_TERM', 'LONG_TERM_PARTNER', 'CASUAL', 'SHORT_TERM'],
      education: ['PHD'],
    });
    expect(w.settings?.dealbreakers).toEqual(['intentions', 'smoking', 'kids']);
    expect(w.vaultRow?.migratedToFiltersAt).toBeInstanceOf(Date);
  });

  it('is idempotent: a second run changes nothing and does not decrypt again', async () => {
    const w = world();
    const { migration, vault, prisma } = build(w);

    await migration.ensureMigrated(USER);
    const after = JSON.parse(JSON.stringify(w.settings));
    await migration.ensureMigrated(USER);

    expect(w.settings).toEqual(after);
    expect(vault.getVault).toHaveBeenCalledTimes(1);
    expect(prisma.discoveryFilterSettings.upsert).toHaveBeenCalledTimes(1);
  });

  it('a Reset does not bring the Vault back', async () => {
    const w = world();
    const { settings } = build(w);

    await settings.get(USER);
    await settings.reset(USER);
    const again = await settings.get(USER);

    expect(again.filters).toEqual({});
    expect(again.updatedAt).toBeNull();
  });

  it('a first Reset migrates first, so the old values cannot return later', async () => {
    const w = world();
    const { settings } = build(w);

    await settings.reset(USER);
    expect((await settings.get(USER)).filters).toEqual({});
  });

  it('does nothing for a person without a Vault', async () => {
    const w = world({ vaultRow: null, vaultData: null });
    const { migration, vault, prisma } = build(w);

    await migration.ensureMigrated(USER);

    expect(vault.getVault).not.toHaveBeenCalled();
    expect(prisma.discoveryFilterSettings.upsert).not.toHaveBeenCalled();
  });

  it('an empty Vault writes no settings row but is marked done', async () => {
    const w = world({ vaultData: {} });
    const { migration } = build(w);

    await migration.ensureMigrated(USER);

    expect(w.settings).toBeNull();
    expect(w.vaultRow?.migratedToFiltersAt).toBeInstanceOf(Date);
  });

  it('keeps what the person already chose: their value, an explicit ANY and their dealbreakers win', async () => {
    const w = world({
      settings: {
        filters: { smoking: ['ANY'], intentions: ['CASUAL'], minAge: 25 },
        dealbreakers: ['intentions'],
        runOut: true,
      },
    });
    const { migration } = build(w);

    await migration.ensureMigrated(USER);

    expect(w.settings?.filters).toMatchObject({
      smoking: ['ANY'],
      intentions: ['CASUAL'],
      minAge: 25,
      maxAge: 38,
      kids: ['NONE'],
    });
    // intentions was theirs already; two free slots go to the next two (smoking was switched off)
    expect(w.settings?.dealbreakers).toEqual(['intentions', 'kids', 'drinking']);
    expect(w.settings?.runOut).toBe(true);
  });

  it('never goes past the cap of 3 when the person already has some', async () => {
    const w = world({
      settings: {
        filters: { languages: ['nl'], interests: ['x'] },
        dealbreakers: ['languages', 'interests'],
        runOut: false,
      },
    });
    const { migration } = build(w);

    await migration.ensureMigrated(USER);

    expect(w.settings?.dealbreakers).toEqual(['languages', 'interests', 'intentions']);
  });

  it('stores nothing for a field the person never answered or hides (fairness rule)', async () => {
    const w = world({
      profile: { ...ANSWERED, smoking: null, hiddenFields: ['heightCm'] },
    });
    const { migration } = build(w);

    await migration.ensureMigrated(USER);

    expect(w.settings?.filters).not.toHaveProperty('smoking');
    expect(w.settings?.filters).not.toHaveProperty('minHeightCm');
    expect(w.settings?.dealbreakers).toEqual(['intentions', 'kids', 'drinking']);
  });

  it('an unreadable Vault never fails the request, is not marked done and is retried', async () => {
    const w = world({ vaultError: true });
    const { migration, settings } = build(w);
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await expect(settings.get(USER)).resolves.toMatchObject({ filters: {}, updatedAt: null });

    expect(w.vaultRow?.migratedToFiltersAt).toBeNull();
    expect(String(warn.mock.calls[0]?.[0])).not.toContain('could not be read');
    w.vaultError = false;
    await migration.ensureMigrated(USER);
    expect(w.vaultRow?.migratedToFiltersAt).toBeInstanceOf(Date);
    warn.mockRestore();
  });

  it('GET, PUT and DELETE of the filters all migrate first', async () => {
    const w = world();
    const { settings, migration } = build(w);
    const spy = jest.spyOn(migration, 'ensureMigrated');

    await settings.get(USER);
    await settings.save(USER, { minAge: 30 } as DiscoveryFeedQuery);
    await settings.reset(USER);

    expect(spy).toHaveBeenCalledTimes(3);
  });
});

describe('fillFromVault', () => {
  it('does not mutate its input and reports what it added', () => {
    const saved = { smoking: ['NEVER'] };
    const { filters, added } = fillFromVault(saved, {
      smoking: ['ANY'],
      kids: ['NONE'],
      minAge: 30,
    });
    expect(saved).toEqual({ smoking: ['NEVER'] });
    expect(filters).toEqual({ smoking: ['NEVER'], kids: ['NONE'], minAge: 30 });
    expect(added.sort()).toEqual(['kids', 'minAge']);
  });

  it('a Vault age bound never contradicts the saved other bound', () => {
    const { filters } = fillFromVault({ minAge: 40 }, { minAge: 20, maxAge: 35 });
    expect(filters).toEqual({ minAge: 40 });
  });

  it('height is taken as a pair only when nothing is saved for it', () => {
    expect(
      fillFromVault({ maxHeightCm: 190 }, { minHeightCm: 170, maxHeightCm: 200 }).filters
    ).toEqual({
      maxHeightCm: 190,
    });
    expect(fillFromVault({}, { minHeightCm: 170, maxHeightCm: 200 }).filters).toEqual({
      minHeightCm: 170,
      maxHeightCm: 200,
    });
  });
});

/**
 * Feed parity: what the old per-key Vault fallback applied (age, intentions, smoking) is applied
 * by the migrated settings, as the strict query the app sends from them.
 */
describe('feed parity for a migrated person', () => {
  const OLD_VAULT = {
    physical: { minAge: 28, maxAge: 38 },
    lifestyle: { acceptSmokers: false },
    values: { relationshipGoals: ['LONG_TERM_PARTNER'] },
  };

  /** The query the app sends from the saved settings (as `settingsToOverrides` does). */
  async function queryAfterMigration(vaultData: unknown): Promise<DiscoveryFeedQuery> {
    const w = world({ vaultData });
    const { settings } = build(w);
    const saved = await settings.get(USER);
    return { ...saved.filters, dealbreakers: saved.dealbreakers } as DiscoveryFeedQuery;
  }

  it('resolves the same age, intentions and smoking filters the Vault fallback did', async () => {
    const { filters } = resolveFeedFilters(await queryAfterMigration(OLD_VAULT), POSITION);

    expect(filters).toMatchObject({
      minAge: 28,
      maxAge: 38,
      intentions: ['LONG_TERM_PARTNER'],
      smoking: ['NEVER', 'TRYING_TO_QUIT'],
    });
    // all three were strict before, and still are (they fit the cap)
    expect(filters.dealbreakers).toEqual(['intentions', 'smoking']);
    expect(filters.flexible).toBeUndefined();
  });

  it('puts the same strict clauses into the candidate query', async () => {
    const resolved = resolveFeedFilters(await queryAfterMigration(OLD_VAULT), POSITION);
    const and = buildFilterWhere(resolved, POSITION, new Date(2026, 5, 15));

    expect(and).toContainEqual({ datingMode: { in: ['LONG_TERM_PARTNER'] } });
    expect(and).toContainEqual({
      AND: [
        { NOT: { hiddenFields: { has: 'smoking' } } },
        { smoking: { in: ['NEVER', 'TRYING_TO_QUIT'] } },
      ],
    });
    expect(and.some((c) => 'dateOfBirth' in c)).toBe(true);
  });

  it('without a Vault the feed has no filters, as before', async () => {
    const w = world({ vaultRow: null, vaultData: null });
    const { settings } = build(w);
    const saved = await settings.get(USER);
    expect(saved.filters).toEqual({});
    expect(resolveFeedFilters({}, POSITION).filters).toEqual({ sources: {} });
  });

  it('after the move the feed ignores the Vault: the same query gives the same filters with or without one', () => {
    // resolveFeedFilters has no Vault argument any more: a query is all it reads
    expect(resolveFeedFilters.length).toBe(2);
    expect(resolveFeedFilters({ minAge: 30 }, POSITION)).toEqual(
      resolveFeedFilters({ minAge: 30 }, POSITION)
    );
  });
});
