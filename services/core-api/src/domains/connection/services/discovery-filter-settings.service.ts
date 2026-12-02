/**
 * Saved Discover filter settings (T-217): one row per account, so the filters follow the person
 * to a new phone, and so their dealbreakers can be checked for the people they appear to.
 *
 * `filters` holds the same values as the feed query (including the explicit `ANY` switch-off).
 * The first read also moves the person's old Vault values in (T-222, `VaultMigrationService`). A dealbreaker is stored only while its filter has a value.
 *
 * @module Connection/Discovery
 */

import { Injectable } from '@nestjs/common';
import { VIEWER_FILTER_SELECT } from './discovery-scan';
import type { Prisma } from '../../../../prisma/generated/prisma/client';
import { stripUnanswered } from './viewer-answers';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { FILTER_ANY } from '../dto/discovery-filters.dto';
import type { DealbreakerKey, DiscoveryFeedQuery } from '../dto/discovery-filters.dto';
import { toStoredSettings } from './filter-settings-values';
import { PREMIUM_FILTER_KEYS } from '../config/filter-tiers';
import {
  applyClear,
  applyFreeSave,
  mergeDealbreakers,
  pausedKeys,
  pausedOnly,
  type StoredSettings,
} from './filter-settings-gate';
import { VaultMigrationService } from './vault-migration.service';

const filtersOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export interface FilterSettings {
  filters: Record<string, unknown>;
  dealbreakers: DealbreakerKey[];
  runOut: boolean;
  /** Null: nothing saved yet. */
  updatedAt: Date | null;
  /** The Vault was just moved in and the one-time notice was not shown yet (T-222). */
  migratedFromVault: boolean;
  /** The Premium filter keys (T-228); empty means everything is free. */
  premiumKeys: string[];
  /** The caller has Premium right now. */
  premium: boolean;
  /** Premium keys with a stored value or dealbreaker while not Premium (kept, not applied). */
  paused: string[];
}

type SettingsData = Pick<FilterSettings, 'filters' | 'dealbreakers' | 'runOut'>;

/** Prisma's code for a Serializable transaction that lost to a concurrent write. */
const WRITE_CONFLICT = 'P2034';

const isWriteConflict = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code === WRITE_CONFLICT;

/**
 * Paused Premium values a free save keeps, under the same fairness rule as the body: nothing is
 * kept for a field the person no longer answers or shows (and so no dealbreaker on it).
 */
function keptAnswered(
  kept: { keptFilters: Record<string, unknown>; keptDealbreakers: DealbreakerKey[] },
  viewer: Parameters<typeof stripUnanswered>[1]
): { filters: Record<string, unknown>; dealbreakers: DealbreakerKey[] } {
  const query = { ...kept.keptFilters, dealbreakers: kept.keptDealbreakers } as DiscoveryFeedQuery;
  const { dealbreakers, ...filters } = stripUnanswered(query, viewer);
  return {
    filters,
    dealbreakers: (dealbreakers ?? []).filter((key): key is DealbreakerKey => key !== FILTER_ANY),
  };
}

/** The access fields of every response. */
function withAccess(
  data: SettingsData,
  rest: { updatedAt: Date | null; migratedFromVault: boolean },
  isPremium: boolean
): FilterSettings {
  const stored: StoredSettings = { filters: data.filters, dealbreakers: data.dealbreakers };
  return {
    ...data,
    ...rest,
    premiumKeys: [...PREMIUM_FILTER_KEYS],
    premium: isPremium,
    paused: pausedKeys(stored, isPremium),
  };
}

@Injectable()
export class DiscoveryFilterSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vaultMigration: VaultMigrationService
  ) {}

  async get(userId: string, isPremium: boolean): Promise<FilterSettings> {
    await this.vaultMigration.ensureMigrated(userId);
    const row = await this.prisma.discoveryFilterSettings.findUnique({ where: { userId } });
    const migratedFromVault = await this.vaultMigration.noticePending(userId);
    if (!row) {
      return withAccess(
        { filters: {}, dealbreakers: [], runOut: false },
        { updatedAt: null, migratedFromVault },
        isPremium
      );
    }
    return withAccess(
      {
        filters: filtersOf(row.filters),
        dealbreakers: row.dealbreakers as DealbreakerKey[],
        runOut: row.runOut,
      },
      { updatedAt: row.updatedAt, migratedFromVault },
      isPremium
    );
  }

  /** The notice was shown. */
  async acknowledgeNotice(userId: string): Promise<void> {
    await this.vaultMigration.acknowledgeNotice(userId);
  }

  /**
   * Replace the saved settings. The body was validated by the DTO (at most 3 dealbreakers). A
   * caller without Premium keeps the saved Premium values and cannot set new ones (T-228, 403).
   */
  async save(
    userId: string,
    body: DiscoveryFeedQuery,
    isPremium: boolean
  ): Promise<FilterSettings> {
    await this.vaultMigration.ensureMigrated(userId);
    return this.serializable((db) => this.saveOnce(db, userId, body, isPremium));
  }

  /** One read-then-write of a save; runs inside {@link serializable}. */
  private async saveOnce(
    db: Prisma.TransactionClient,
    userId: string,
    body: DiscoveryFeedQuery,
    isPremium: boolean
  ): Promise<FilterSettings> {
    const [viewer, row] = await Promise.all([
      db.profile.findUnique({ where: { userId }, select: VIEWER_FILTER_SELECT }),
      isPremium
        ? Promise.resolve(null)
        : db.discoveryFilterSettings.findUnique({ where: { userId } }),
    ]);
    const stored: StoredSettings = {
      filters: filtersOf(row?.filters),
      dealbreakers: row?.dealbreakers ?? [],
    };
    const free = isPremium ? null : applyFreeSave(body, stored);
    // Fairness: nothing is stored for a field the person never answered (and so no dealbreaker on it)
    const base = toStoredSettings(stripUnanswered(applyClear(free?.body ?? body), viewer));
    const kept = free ? keptAnswered(free, viewer) : null;
    const data = kept
      ? {
          ...base,
          filters: { ...base.filters, ...kept.filters },
          dealbreakers: mergeDealbreakers(base.dealbreakers, kept.dealbreakers),
        }
      : base;
    const saved = await db.discoveryFilterSettings.upsert({
      where: { userId },
      create: { userId, ...data, filters: data.filters as object },
      update: { ...data, filters: data.filters as object },
    });
    return withAccess(data, { updatedAt: saved.updatedAt, migratedFromVault: false }, isPremium);
  }

  /**
   * Runs a read-then-write of the settings row as one Serializable transaction, so a change from
   * another device between the read and the write (for example a clear) is not undone. A lost
   * race is retried once with fresh data.
   */
  private async serializable<T>(work: (db: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    const run = () => this.prisma.$transaction(work, { isolationLevel: 'Serializable' });
    try {
      return await run();
    } catch (error) {
      if (!isWriteConflict(error)) throw error;
      return run();
    }
  }

  /**
   * Reset: back to the defaults (a missing row means the same). Without Premium the paused
   * Premium values stay: they come back with Premium, and `clear` removes one on purpose.
   */
  async reset(userId: string, isPremium: boolean): Promise<FilterSettings> {
    // Migrate first, so the Vault cannot come back after a Reset
    await this.vaultMigration.ensureMigrated(userId);
    return this.serializable((db) => this.resetOnce(db, userId, isPremium));
  }

  /** One read-then-write of a reset; runs inside {@link serializable}. */
  private async resetOnce(
    db: Prisma.TransactionClient,
    userId: string,
    isPremium: boolean
  ): Promise<FilterSettings> {
    const row = isPremium
      ? null
      : await db.discoveryFilterSettings.findUnique({ where: { userId } });
    const kept = row
      ? pausedOnly({ filters: filtersOf(row.filters), dealbreakers: row.dealbreakers })
      : null;
    if (!kept) {
      await db.discoveryFilterSettings.deleteMany({ where: { userId } });
      return withAccess(
        { filters: {}, dealbreakers: [], runOut: false },
        { updatedAt: null, migratedFromVault: false },
        isPremium
      );
    }
    const data = { ...kept, runOut: false };
    const saved = await db.discoveryFilterSettings.upsert({
      where: { userId },
      create: { userId, ...data, filters: data.filters as object },
      update: { ...data, filters: data.filters as object },
    });
    return withAccess(data, { updatedAt: saved.updatedAt, migratedFromVault: false }, isPremium);
  }
}
