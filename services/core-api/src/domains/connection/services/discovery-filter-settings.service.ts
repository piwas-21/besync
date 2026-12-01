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
import { stripUnanswered } from './viewer-answers';
import { PrismaService } from '../../../common/prisma/prisma.service';
import type { DealbreakerKey, DiscoveryFeedQuery } from '../dto/discovery-filters.dto';
import { toStoredSettings } from './filter-settings-values';
import { VaultMigrationService } from './vault-migration.service';

export interface FilterSettings {
  filters: Record<string, unknown>;
  dealbreakers: DealbreakerKey[];
  runOut: boolean;
  /** Null: nothing saved yet. */
  updatedAt: Date | null;
  /** The Vault was just moved in and the one-time notice was not shown yet (T-222). */
  migratedFromVault: boolean;
}

@Injectable()
export class DiscoveryFilterSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vaultMigration: VaultMigrationService
  ) {}

  async get(userId: string): Promise<FilterSettings> {
    await this.vaultMigration.ensureMigrated(userId);
    const row = await this.prisma.discoveryFilterSettings.findUnique({ where: { userId } });
    const migratedFromVault = await this.vaultMigration.noticePending(userId);
    if (!row) {
      return { filters: {}, dealbreakers: [], runOut: false, updatedAt: null, migratedFromVault };
    }
    return {
      filters:
        row.filters && typeof row.filters === 'object' && !Array.isArray(row.filters)
          ? (row.filters as Record<string, unknown>)
          : {},
      dealbreakers: row.dealbreakers as DealbreakerKey[],
      runOut: row.runOut,
      updatedAt: row.updatedAt,
      migratedFromVault,
    };
  }

  /** The notice was shown. */
  async acknowledgeNotice(userId: string): Promise<void> {
    await this.vaultMigration.acknowledgeNotice(userId);
  }

  /** Replace the saved settings. The body was validated by the DTO (at most 3 dealbreakers). */
  async save(userId: string, body: DiscoveryFeedQuery): Promise<FilterSettings> {
    await this.vaultMigration.ensureMigrated(userId);
    // Fairness: nothing is stored for a field the person never answered (and so no dealbreaker on it)
    const viewer = await this.prisma.profile.findUnique({
      where: { userId },
      select: VIEWER_FILTER_SELECT,
    });
    const data = toStoredSettings(stripUnanswered(body, viewer));
    const row = await this.prisma.discoveryFilterSettings.upsert({
      where: { userId },
      create: { userId, ...data, filters: data.filters as object },
      update: { ...data, filters: data.filters as object },
    });
    return { ...data, updatedAt: row.updatedAt, migratedFromVault: false };
  }

  /** Reset: back to the defaults (a missing row means the same). */
  async reset(userId: string): Promise<FilterSettings> {
    // Migrate first, so the Vault cannot come back after a Reset
    await this.vaultMigration.ensureMigrated(userId);
    await this.prisma.discoveryFilterSettings.deleteMany({ where: { userId } });
    return {
      filters: {},
      dealbreakers: [],
      runOut: false,
      updatedAt: null,
      migratedFromVault: false,
    };
  }
}
