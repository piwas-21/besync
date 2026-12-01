/**
 * Saved Discover filter settings (T-217): one row per account, so the filters follow the person
 * to a new phone, and so their dealbreakers can be checked for the people they appear to.
 *
 * `filters` holds the same values as the feed query (including the explicit `ANY` that keeps a
 * Vault value switched off, T-118). A dealbreaker is stored only while its filter has a value.
 *
 * @module Connection/Discovery
 */

import { Injectable } from '@nestjs/common';
import { VIEWER_FILTER_SELECT } from './discovery-scan';
import { stripUnanswered } from './viewer-answers';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  DEALBREAKER_KEYS,
  FILTER_ANY,
  MAX_DEALBREAKERS,
  type DealbreakerKey,
  type DiscoveryFeedQuery,
} from '../dto/discovery-filters.dto';

/** The feed-query keys that are stored as filter values (not the dealbreakers or run-out flag). */
const VALUE_KEYS = [
  'minAge',
  'maxAge',
  'maxDistanceKm',
  'intentions',
  'languages',
  'familyPlans',
  'smoking',
  'interests',
  'minHeightCm',
  'maxHeightCm',
  'education',
  'exercise',
  'drinking',
  'kids',
  'lookingFor',
  'starSign',
  'cannabis',
  'verifiedOnly',
] as const satisfies readonly (keyof DiscoveryFeedQuery)[];

export interface FilterSettings {
  filters: Record<string, unknown>;
  dealbreakers: DealbreakerKey[];
  runOut: boolean;
  /** Null: nothing saved yet. */
  updatedAt: Date | null;
}

const isRealList = (v: unknown): boolean =>
  Array.isArray(v) && v.length > 0 && !(v.length === 1 && v[0] === FILTER_ANY);

/** Does the stored filter set hold a real value for this preference? */
function hasValue(filters: Record<string, unknown>, key: DealbreakerKey): boolean {
  if (key === 'height') {
    return typeof filters.minHeightCm === 'number' || typeof filters.maxHeightCm === 'number';
  }
  if (key === 'verified') return filters.verifiedOnly === true;
  return isRealList(filters[key]);
}

/** Pure: the row to store for a validated body (values only, dealbreakers that have a value). */
export function toStoredSettings(body: DiscoveryFeedQuery): {
  filters: Record<string, unknown>;
  dealbreakers: DealbreakerKey[];
  runOut: boolean;
} {
  const filters: Record<string, unknown> = {};
  for (const key of VALUE_KEYS) {
    const value = body[key];
    if (value !== undefined) filters[key] = value;
  }
  const known = new Set<string>(DEALBREAKER_KEYS);
  const wanted = (body.dealbreakers ?? []).filter(
    (k): k is DealbreakerKey => known.has(k) && hasValue(filters, k as DealbreakerKey)
  );
  return {
    filters,
    dealbreakers: Array.from(new Set(wanted)).slice(0, MAX_DEALBREAKERS),
    runOut: body.runOut === true,
  };
}

@Injectable()
export class DiscoveryFilterSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<FilterSettings> {
    const row = await this.prisma.discoveryFilterSettings.findUnique({ where: { userId } });
    if (!row) return { filters: {}, dealbreakers: [], runOut: false, updatedAt: null };
    return {
      filters:
        row.filters && typeof row.filters === 'object' && !Array.isArray(row.filters)
          ? (row.filters as Record<string, unknown>)
          : {},
      dealbreakers: row.dealbreakers as DealbreakerKey[],
      runOut: row.runOut,
      updatedAt: row.updatedAt,
    };
  }

  /** Replace the saved settings. The body was validated by the DTO (at most 3 dealbreakers). */
  async save(userId: string, body: DiscoveryFeedQuery): Promise<FilterSettings> {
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
    return { ...data, updatedAt: row.updatedAt };
  }

  /** Reset: back to the defaults (a missing row means the same). */
  async reset(userId: string): Promise<FilterSettings> {
    await this.prisma.discoveryFilterSettings.deleteMany({ where: { userId } });
    return { filters: {}, dealbreakers: [], runOut: false, updatedAt: null };
  }
}
