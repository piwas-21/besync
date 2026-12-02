import { discoveryApi, type FilterAccess, type SavedFilterSettings } from '../../../api/discover';
import type { PendingSync } from './pendingSync';
import { toWire } from './premiumAccess';
import { afterReset } from './savedSettings';
import type { FilterOverrides } from './types';

/** What a push from the device left standing on the account. */
export interface PushOutcome {
  overrides: FilterOverrides;
  stamp: string | null;
  /** The account's answer, for its Premium information (undefined: an empty answer). */
  answer?: SavedFilterSettings;
}

/** Saves the device copy to the account; `clear` is sent only when it names something (a plain save otherwise). */
export async function pushOverrides(
  overrides: FilterOverrides,
  access: FilterAccess,
  clear?: readonly string[],
): Promise<SavedFilterSettings | undefined> {
  const body = toWire(overrides, access);
  return clear && clear.length > 0
    ? discoveryApi.saveFilterSettings(body, clear)
    : discoveryApi.saveFilterSettings(body);
}

/**
 * Pushes what the account never confirmed, once, on load. A pending change (or Reset) goes while the
 * account still carries the stamp it was made on; the first load after the update moves an older
 * build's device copy to an account with nothing saved. Null: nothing to push, the account's copy
 * stands. A pending change sends the paused keys it removed again (`pending.clear`).
 */
export async function pushPendingOnLoad(
  device: FilterOverrides,
  pending: PendingSync | null,
  saved: SavedFilterSettings,
  access: FilterAccess,
): Promise<PushOutcome | null> {
  if (pending && (pending.base === undefined || pending.base === saved.updatedAt)) {
    if (pending.reset) {
      const answer = await discoveryApi.resetFilterSettings();
      return { ...afterReset(answer), answer };
    }
    const answer = await pushOverrides(device, access, pending.clear);
    return { overrides: device, stamp: answer?.updatedAt ?? null, answer };
  }
  if (!pending && saved.updatedAt === null && Object.keys(device).length > 0) {
    const answer = await pushOverrides(device, access);
    return { overrides: device, stamp: answer?.updatedAt ?? null, answer };
  }
  return null;
}
