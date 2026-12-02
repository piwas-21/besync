import type { FilterAccess, SavedFilterSettings } from '../../../api/discover';
import { NO_ACCESS } from './premiumAccess';
import { sanitizeOverrides } from './storage';
import type { FilterOverrides } from './types';

/** The access answer inside a settings response; an older server (or a bare answer) means nothing is Premium. */
export const accessOf = (saved: SavedFilterSettings | undefined): FilterAccess =>
  saved && Array.isArray(saved.premiumKeys) ? { premiumKeys: saved.premiumKeys, premium: saved.premium === true } : NO_ACCESS;

/** The saved account settings as overrides (same shape the feed takes); nothing saved = none. */
export function settingsToOverrides(saved: SavedFilterSettings): FilterOverrides {
  if (saved.updatedAt === null) return {};
  return sanitizeOverrides({ ...saved.filters, dealbreakers: saved.dealbreakers, runOut: saved.runOut });
}

/**
 * What stands on screen after the account answered a Reset (DELETE /discovery/filters). Without
 * Premium the server keeps the paused Premium values, so the answer can carry a non-null
 * `updatedAt` and values: those stay visible (paused) and that stamp is the one later changes
 * build on. An empty answer (an older server) means everything was deleted.
 */
export function afterReset(answer: SavedFilterSettings | undefined): { overrides: FilterOverrides; stamp: string | null } {
  return answer
    ? { overrides: settingsToOverrides(answer), stamp: answer.updatedAt }
    : { overrides: {}, stamp: null };
}
