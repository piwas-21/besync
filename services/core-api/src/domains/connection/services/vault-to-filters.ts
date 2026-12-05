/**
 * Pure mapping of the retired Vault (T-222) onto Discover filter settings (Filters v3).
 *
 * Every Vault value was a "must", so every mapped value is a preference; at most
 * `MAX_DEALBREAKERS` of them become dealbreakers, taken in `DEALBREAKER_PRIORITY` order. Age is a
 * Basic (always applied, never a dealbreaker) and so never uses a slot.
 *
 * | Vault key                           | Filter key / value                                        |
 * | ----------------------------------- | --------------------------------------------------------- |
 * | physical.minAge / maxAge            | minAge / maxAge (Basics)                                  |
 * | physical.minHeight / maxHeight      | minHeightCm / maxHeightCm (`height`)                      |
 * | lifestyle.acceptSmokers = false     | smoking NEVER, TRYING_TO_QUIT                             |
 * | lifestyle.acceptDrinkers = false    | drinking NEVER, SOBER                                     |
 * | lifestyle.acceptWithChildren = false| kids NONE                                                 |
 * | lifestyle.acceptPetOwners           | no equivalent filter: stays in the retained Vault only    |
 * | values.relationshipGoals            | intentions, via `LEGACY_GOAL_MAP` (current keys pass)     |
 * | values.educationLevels              | education (only values the profile knows)                 |
 *
 * @module Connection/Vault
 */

import {
  DATING_MODES,
  FILTER_MAX_AGE,
  FILTER_MIN_AGE,
  MAX_DEALBREAKERS,
  type DealbreakerKey,
} from '../dto/discovery-filters.dto';
import type { DealbreakersDto } from '../dto/vault.dto';
import { EDUCATION_LEVELS } from '../../identity/constants/profile-options';

/**
 * The first Vault screen offered four goals; only CASUAL is a current intention key. Each old goal
 * maps to the current intentions that satisfy it (the Vault meant "open to any of these").
 */
export const LEGACY_GOAL_MAP: Readonly<Record<string, readonly string[]>> = {
  CASUAL: ['CASUAL', 'SHORT_TERM'],
  DATING: ['OPEN_TO_EITHER', 'SHORT_TERM', 'LONG_TERM'],
  SERIOUS: ['LONG_TERM', 'LONG_TERM_PARTNER'],
  MARRIAGE: ['LONG_TERM_PARTNER'],
};

/**
 * Which preferences get the (at most 3) dealbreaker slots, first to last. The two the old feed
 * really applied (what they are looking for, smoking) come first so the feed keeps its meaning;
 * then the lifestyle and family answers; the physical and education ones last.
 */
export const DEALBREAKER_PRIORITY = [
  'intentions',
  'smoking',
  'kids',
  'drinking',
  'height',
  'education',
] as const satisfies readonly DealbreakerKey[];

export interface MappedVault {
  /** Filter values, in the shape the feed query and `discovery_filter_settings.filters` use. */
  filters: Record<string, unknown>;
}

const unique = <T>(values: readonly T[]): T[] => Array.from(new Set(values));
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isStringList = (v: unknown): v is string[] => Array.isArray(v);

/** The current intention keys for the Vault's goals (old and current keys, unknown ones dropped). */
export function mapGoals(goals: unknown): string[] {
  if (!isStringList(goals)) return [];
  const out: string[] = [];
  for (const goal of goals) {
    if (typeof goal !== 'string') continue;
    const mapped = LEGACY_GOAL_MAP[goal];
    if (mapped) out.push(...mapped);
    else if ((DATING_MODES as readonly string[]).includes(goal)) out.push(goal);
  }
  return unique(out);
}

function ordered(a: number | undefined, b: number | undefined): [number?, number?] {
  return a !== undefined && b !== undefined && a > b ? [b, a] : [a, b];
}

/** Map decrypted Vault dealbreakers to filter values. Never throws on odd stored data. */
export function mapVaultToFilters(vault: DealbreakersDto | null | undefined): MappedVault {
  const filters: Record<string, unknown> = {};
  const physical = vault?.physical;
  const lifestyle = vault?.lifestyle;
  const values = vault?.values;

  const [minAge, maxAge] = ordered(
    isInt(physical?.minAge, FILTER_MIN_AGE, FILTER_MAX_AGE) ? physical?.minAge : undefined,
    isInt(physical?.maxAge, FILTER_MIN_AGE, FILTER_MAX_AGE) ? physical?.maxAge : undefined
  );
  if (minAge !== undefined) filters.minAge = minAge;
  if (maxAge !== undefined) filters.maxAge = maxAge;

  const [minHeight, maxHeight] = ordered(
    isInt(physical?.minHeight, 100, 250) ? physical?.minHeight : undefined,
    isInt(physical?.maxHeight, 100, 250) ? physical?.maxHeight : undefined
  );
  if (minHeight !== undefined) filters.minHeightCm = minHeight;
  if (maxHeight !== undefined) filters.maxHeightCm = maxHeight;

  if (lifestyle?.acceptSmokers === false) filters.smoking = ['NEVER', 'TRYING_TO_QUIT'];
  if (lifestyle?.acceptDrinkers === false) filters.drinking = ['NEVER', 'SOBER'];
  if (lifestyle?.acceptWithChildren === false) filters.kids = ['NONE'];

  const intentions = mapGoals(values?.relationshipGoals);
  if (intentions.length > 0) filters.intentions = intentions;

  const education = isStringList(values?.educationLevels)
    ? unique(
        values.educationLevels.filter((e) => (EDUCATION_LEVELS as readonly string[]).includes(e))
      )
    : [];
  if (education.length > 0) filters.education = education;

  return { filters };
}

/** Does the filter set hold a value for this dealbreaker key? */
export function hasMappedValue(filters: Record<string, unknown>, key: DealbreakerKey): boolean {
  if (key === 'height') {
    return filters.minHeightCm !== undefined || filters.maxHeightCm !== undefined;
  }
  const value = filters[key];
  return Array.isArray(value) && value.length > 0;
}

/**
 * The dealbreakers among the mapped keys: the highest-priority ones that hold a value, up to the
 * number of free slots (the cap minus dealbreakers the person already has).
 */
export function pickDealbreakers(
  filters: Record<string, unknown>,
  free: number = MAX_DEALBREAKERS
): DealbreakerKey[] {
  return DEALBREAKER_PRIORITY.filter((key) => hasMappedValue(filters, key)).slice(
    0,
    Math.max(0, free)
  );
}
