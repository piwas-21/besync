/**
 * One-time move of the retired Vault into Discover filter settings (T-222).
 *
 * Why lazily on first read, not a script or SQL: the Vault is encrypted with a key only the app
 * holds (a SQL migration cannot decrypt it), and a script needs a separate run per environment
 * that someone can forget. Running it where the settings are read (GET/PUT/DELETE
 * /discovery/filters) migrates each person exactly when their app asks for their filters, needs no
 * deploy step and no downtime, and a failure for one person (unreadable ciphertext) never blocks
 * anyone else or the request itself.
 *
 * Idempotent: the Vault row carries `migratedToFiltersAt`; once set nothing runs again, so a later
 * Reset in the sheet does not bring old values back. The merge itself only fills keys the person's
 * settings do not have, so even a repeated or racing run produces the same result. The encrypted
 * row is kept (grace period, then a follow-up drops it); it stays in the GDPR export and is erased
 * with the account.
 *
 * @module Connection/Vault
 */

import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  MAX_DEALBREAKERS,
  type DealbreakerKey,
  type DiscoveryFeedQuery,
} from '../dto/discovery-filters.dto';
import { toStoredSettings } from './filter-settings-values';
import { mapVaultToFilters, pickDealbreakers } from './vault-to-filters';
import { VaultService } from './vault.service';

type Filters = Record<string, unknown>;

const isObject = (v: unknown): v is Filters => !!v && typeof v === 'object' && !Array.isArray(v);

const RANGE_KEYS = new Set(['minAge', 'maxAge', 'minHeightCm', 'maxHeightCm']);

/** Fill each unsaved bound of one range, unless it would cross the other bound. */
function fillRange(
  saved: Filters,
  mapped: Filters,
  filters: Readonly<Filters>,
  add: (key: string, value: number) => void,
  lo: string,
  hi: string
): void {
  for (const [key, other] of [
    [lo, hi],
    [hi, lo],
  ] as const) {
    const value = mapped[key];
    if (saved[key] !== undefined || typeof value !== 'number') continue;
    const bound = filters[other];
    const fits = typeof bound !== 'number' || (key === lo ? value <= bound : value >= bound);
    if (fits) add(key, value);
  }
}

/**
 * Pure: fill the saved filters with the mapped Vault values. The person's own saved value (an
 * explicit ANY too) always wins per key; age fills one bound at a time and never contradicts the
 * other. Returns the new filters and the keys that were added (a new object, nothing mutated).
 */
export function fillFromVault(
  saved: Filters,
  mapped: Filters
): { filters: Filters; added: string[] } {
  const filters: Filters = { ...saved };
  const added: string[] = [];
  const add = (key: string, value: unknown) => {
    filters[key] = value;
    added.push(key);
  };
  for (const [key, value] of Object.entries(mapped)) {
    if (!RANGE_KEYS.has(key) && saved[key] === undefined) add(key, value);
  }
  // Age fills one bound at a time and never contradicts the other; height is all or nothing.
  const heightSaved = saved.minHeightCm !== undefined || saved.maxHeightCm !== undefined;
  fillRange(saved, mapped, filters, add, 'minAge', 'maxAge');
  if (!heightSaved) fillRange(saved, mapped, filters, add, 'minHeightCm', 'maxHeightCm');
  return { filters, added };
}

@Injectable()
export class VaultMigrationService {
  private readonly logger = new Logger(VaultMigrationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: VaultService
  ) {}

  /**
   * Make sure the person's Vault is in their filter settings. Never throws: a failure is logged
   * (user id and a generic message only) and tried again on the next read.
   */
  async ensureMigrated(userId: string): Promise<void> {
    try {
      const row = await this.prisma.vault.findUnique({
        where: { userId },
        select: { migratedToFiltersAt: true },
      });
      if (!row || row.migratedToFiltersAt) return;
      await this.migrate(userId);
    } catch {
      this.logger.warn(`Vault could not be moved to the filters (user ${userId}); will retry`);
    }
  }

  private async migrate(userId: string): Promise<void> {
    // Decrypt first: an unreadable Vault claims nothing and is retried on the next read
    const vault = await this.vault.getVault(userId);
    // Everything is stored, answered or not: the fairness rule is enforced when the filters are
    // read (the feed ignores a filter on a field its owner never answered or hides), so the value
    // takes effect as soon as the person answers or shows that field. Nothing is lost.
    const mapped = mapVaultToFilters(vault?.dealbreakers).filters;
    const claimedAt = new Date();

    const added = await this.prisma.$transaction(async (tx) => {
      // Claim first, in the same transaction as the write: only one caller moves the values, and
      // a save that lands meanwhile cannot be overwritten by a stale copy.
      const { count } = await tx.vault.updateMany({
        where: { userId, migratedToFiltersAt: null },
        data: { migratedToFiltersAt: claimedAt },
      });
      if (count !== 1) return null;
      const existing = await tx.discoveryFilterSettings.findUnique({ where: { userId } });
      const saved = isObject(existing?.filters) ? existing.filters : {};
      const { filters, added: keys } = fillFromVault(saved, mapped);
      if (keys.length === 0) return 0;
      const have = (existing?.dealbreakers ?? []) as DealbreakerKey[];
      const onlyAdded = Object.fromEntries(keys.map((k) => [k, filters[k]]));
      const fresh = pickDealbreakers(onlyAdded, MAX_DEALBREAKERS - have.length).filter(
        (k) => !have.includes(k)
      );
      const data = toStoredSettings({
        ...(filters as DiscoveryFeedQuery),
        dealbreakers: [...have, ...fresh],
        runOut: existing?.runOut === true,
      });
      await tx.discoveryFilterSettings.upsert({
        where: { userId },
        create: { userId, ...data, filters: data.filters as object },
        update: { ...data, filters: data.filters as object },
      });
      await tx.vault.updateMany({ where: { userId }, data: { migrationNoticePending: true } });
      return keys.length;
    });
    if (added !== null) {
      this.logger.log(`Vault of user ${userId} moved to the filters (${added} keys)`);
    }
  }

  /** Is the one-time "we moved your Vault preferences" line still to be shown? */
  async noticePending(userId: string): Promise<boolean> {
    const row = await this.prisma.vault.findUnique({
      where: { userId },
      select: { migrationNoticePending: true },
    });
    return row?.migrationNoticePending === true;
  }

  /** The line was shown: never show it again. */
  async acknowledgeNotice(userId: string): Promise<void> {
    await this.prisma.vault.updateMany({
      where: { userId, migrationNoticePending: true },
      data: { migrationNoticePending: false },
    });
  }
}
