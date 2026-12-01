/**
 * Fairness rule on the server (T-217): a preference filter only counts when the viewer answered
 * that field on their own profile AND shows it. A field left empty, answered "Prefer not to say" or
 * hidden from other people (T-219 `hiddenFields`) is unanswered: a filter on it is ignored, and so
 * is its dealbreaker, so nobody can filter on what they do not show themselves. The same test tells
 * whether the owner of a stored dealbreaker still stands behind it. Basics, `verified` and the
 * explicit `ANY` off-switch are never touched.
 *
 * @module Connection/Discovery
 */

import { PREFER_NOT_TO_SAY } from '../../identity/constants/profile-options';
import type { DiscoveryFeedQuery } from '../dto/discovery-filters.dto';
import { FILTER_ANY } from '../dto/discovery-filters.dto';
import { LIST_COLUMNS, type FilterCandidate } from './discovery-filters';

type ListKey = keyof typeof LIST_COLUMNS;

/** Did this person answer and show the list field? Empty, null, "Prefer not to say" and hidden are no. */
function answeredList(viewer: FilterCandidate | null, key: ListKey): boolean {
  const column = LIST_COLUMNS[key].column;
  if (viewer?.hiddenFields?.includes(column)) return false;
  const value = viewer?.[column];
  if (Array.isArray(value)) return value.some((v) => v !== PREFER_NOT_TO_SAY);
  return value !== null && value !== undefined && value !== PREFER_NOT_TO_SAY;
}

const answeredHeight = (p: FilterCandidate | null): boolean =>
  typeof p?.heightCm === 'number' && !p.hiddenFields?.includes('heightCm');

/** Did this person answer and show the field behind a preference (a dealbreaker key)? */
export function isFieldAnswered(person: FilterCandidate | null, key: string): boolean {
  if (key === 'verified') return true;
  if (key === 'height') return answeredHeight(person);
  return key in LIST_COLUMNS ? answeredList(person, key as ListKey) : true;
}

/** A copy of the query without the preference filters (and dealbreakers) the viewer never answered. */
export function stripUnanswered(
  query: DiscoveryFeedQuery,
  viewer: FilterCandidate | null
): DiscoveryFeedQuery {
  const out: DiscoveryFeedQuery = { ...query };
  const dropped = new Set<string>();
  for (const key of Object.keys(LIST_COLUMNS) as ListKey[]) {
    const given = out[key];
    const isOff = Array.isArray(given) && given.length === 1 && given[0] === FILTER_ANY;
    if (given !== undefined && !isOff && !answeredList(viewer, key)) {
      delete out[key];
      dropped.add(key);
    }
  }
  if (!answeredHeight(viewer)) {
    if (out.minHeightCm !== undefined || out.maxHeightCm !== undefined) dropped.add('height');
    delete out.minHeightCm;
    delete out.maxHeightCm;
  }
  if (out.dealbreakers && dropped.size > 0) {
    const kept = out.dealbreakers.filter((k) => !dropped.has(k));
    out.dealbreakers = kept.length > 0 ? kept : [FILTER_ANY];
  }
  if (out.flexible && dropped.size > 0) out.flexible = out.flexible.filter((k) => !dropped.has(k));
  return out;
}
