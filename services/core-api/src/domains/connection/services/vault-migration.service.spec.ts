/**
 * Vault move into Filters v3 (T-222): merge rules, idempotency, the cap of 3, fairness, failures,
 * the settings service hook and feed parity for migrated people.
 */

import { Logger } from '@nestjs/common';
import { fillFromVault, VaultMigrationService } from './vault-migration.service';
import { DiscoveryFilterSettingsService } from './discovery-filter-settings.service';
import { buildFilterWhere, resolveFeedFilters } from './discovery-filters';
import type { DiscoveryFeedQuery } from '../dto/discovery-filters.dto';
import { stripUnanswered } from './viewer-answers';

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
  vaultRow: { migratedToFiltersAt: Date | null; migrationNoticePending: boolean } | null;
  settings: { filters: Record<string, unknown>; dealbreakers: string[]; runOut: boolean } | null;
  profile: Record<string, unknown> | null;
  vaultData: unknown;
  vaultError: boolean;
}

function build(world: World) {
  const prisma = {
    vault: {
      findUnique: jest.fn(async () => world.vaultRow),
      updateMany: jest.fn(
        async ({
          data,
        }: {
          data: { migratedToFiltersAt?: Date; migrationNoticePending?: boolean };
        }) => {
          if (!world.vaultRow) return { count: 0 };
          if (data.migratedToFiltersAt) {
            if (world.vaultRow.migratedToFiltersAt) return { count: 0 };
            world.vaultRow.migratedToFiltersAt = data.migratedToFiltersAt;
          }
          if (data.migrationNoticePending !== undefined) {
            world.vaultRow.migrationNoticePending = data.migrationNoticePending;
          }
          return { count: 1 };
        }
      ),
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
  // The claim and the write share one transaction: the mock runs it against the same client
  (prisma as Record<string, unknown>).$transaction = async (fn: (tx: unknown) => unknown) =>
    fn(prisma);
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
  vaultRow: { migratedToFiltersAt: null, migrationNoticePending: false },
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

    await settings.get(USER, true);
    await settings.reset(USER, true);
    const again = await settings.get(USER, true);

    expect(again.filters).toEqual({});
    expect(again.updatedAt).toBeNull();
  });

  it('a first Reset migrates first, so the old values cannot return later', async () => {
    const w = world();
    const { settings } = build(w);

    await settings.reset(USER, true);
    expect((await settings.get(USER, true)).filters).toEqual({});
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

  it('keeps the values for fields the person has not answered or hides, and they take effect once answered or shown', async () => {
    const w = world({ profile: { ...ANSWERED, smoking: null, hiddenFields: ['heightCm'] } });
    const { migration, settings } = build(w);

    await migration.ensureMigrated(USER);

    // nothing is lost: stored as mapped, dealbreakers by priority
    expect(w.settings?.filters).toMatchObject({
      smoking: ['NEVER', 'TRYING_TO_QUIT'],
      minHeightCm: 170,
    });
    expect(w.settings?.dealbreakers).toEqual(['intentions', 'smoking', 'kids']);

    // read time: the feed ignores a filter on a field its owner does not answer or shows...
    const saved = await settings.get(USER, true);
    const query = { ...saved.filters, dealbreakers: saved.dealbreakers } as DiscoveryFeedQuery;
    const hidden = { ...ANSWERED, smoking: null, hiddenFields: ['heightCm'] };
    const stripped = stripUnanswered(query, hidden as never);
    expect(stripped.smoking).toBeUndefined();
    expect(stripped.minHeightCm).toBeUndefined();
    expect(stripped.dealbreakers).not.toContain('smoking');
    // ...and applies it as soon as they answer it and show the height
    const answered = stripUnanswered(query, { ...ANSWERED, hiddenFields: [] } as never);
    expect(answered.smoking).toEqual(['NEVER', 'TRYING_TO_QUIT']);
    expect(answered.minHeightCm).toBe(170);
    expect(answered.dealbreakers).toContain('smoking');
    expect(resolveFeedFilters(answered, POSITION).filters.smoking).toEqual([
      'NEVER',
      'TRYING_TO_QUIT',
    ]);
  });

  it('a second, concurrent run loses the claim and writes nothing (claim inside the transaction)', async () => {
    const w = world();
    const { migration, prisma } = build(w);

    await migration.ensureMigrated(USER);
    prisma.discoveryFilterSettings.upsert.mockClear();
    // another request read the row as unmigrated before the first one claimed it
    await (migration as unknown as { migrate(id: string): Promise<void> }).migrate(USER);

    expect(prisma.discoveryFilterSettings.upsert).not.toHaveBeenCalled();
  });

  it('claims before it writes, both inside one transaction', async () => {
    const w = world();
    const { migration, prisma } = build(w);
    const order: string[] = [];
    const claim = prisma.vault.updateMany.getMockImplementation()!;
    prisma.vault.updateMany.mockImplementation(
      async (arg: { data: { migratedToFiltersAt?: Date; migrationNoticePending?: boolean } }) => {
        order.push('claim');
        return claim(arg);
      }
    );
    prisma.discoveryFilterSettings.upsert.mockImplementationOnce(async () => {
      order.push('write');
      return { updatedAt: new Date() };
    });

    await migration.ensureMigrated(USER);

    expect(order.slice(0, 2)).toEqual(['claim', 'write']);
  });

  it('shows the one-time notice only when values were moved, until it is acknowledged', async () => {
    const w = world();
    const { settings } = build(w);

    expect((await settings.get(USER, true)).migratedFromVault).toBe(true);
    expect((await settings.get(USER, true)).migratedFromVault).toBe(true);
    await settings.acknowledgeNotice(USER);
    expect((await settings.get(USER, true)).migratedFromVault).toBe(false);
  });

  it('shows no notice for an empty Vault or when nothing was added', async () => {
    const w = world({ vaultData: {} });
    const { settings } = build(w);
    expect((await settings.get(USER, true)).migratedFromVault).toBe(false);
  });

  it('an unreadable Vault never fails the request, is not marked done and is retried', async () => {
    const w = world({ vaultError: true });
    const { migration, settings } = build(w);
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await expect(settings.get(USER, true)).resolves.toMatchObject({ filters: {}, updatedAt: null });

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

    await settings.get(USER, true);
    await settings.save(USER, { minAge: 30 } as DiscoveryFeedQuery, true);
    await settings.reset(USER, true);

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
    const saved = await settings.get(USER, true);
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
    const saved = await settings.get(USER, true);
    expect(saved.filters).toEqual({});
    expect(resolveFeedFilters({}, POSITION).filters).toEqual({ sources: {} });
  });

  it('after the move the feed ignores the Vault: the same query gives the same filters with or without one', () => {
    // resolveFeedFilters has no Vault argument any more: a query is all it reads
    expect(resolveFeedFilters).toHaveLength(2);
    expect(resolveFeedFilters({ minAge: 30 }, POSITION)).toEqual(
      resolveFeedFilters({ minAge: 30 }, POSITION)
    );
  });
});
