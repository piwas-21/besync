/**
 * The "pending" mark of a filter change (or Reset) the account has not confirmed yet, per user id,
 * kept on the device next to the filter copy (see storage.ts). Best effort: a failed read means
 * "nothing pending", a failed write is ignored.
 */
import { storage } from '../../../utils/storage';

const PENDING_PREFIX = 'besync.discover.filters.pending.';
const MAX_CLEAR_KEYS = 12;
const MAX_KEY_LENGTH = 40;

/**
 * A change (or a Reset) the account has not confirmed yet. `base` is the account's own `updatedAt`
 * stamp the change was made on top of (null: nothing was saved; undefined: not known, the account
 * could not be read). The device clock is never compared with the account's: the change is pushed
 * only while the account still carries that stamp, so nobody changed it from another phone since.
 * `seq` orders the device copies (each new change gets the next number).
 */
export interface PendingSync {
  seq: number;
  /** The change is a Reset: the account's copy must be deleted, not replaced. */
  reset: boolean;
  base?: string | null;
  /** Paused Premium keys the person removed (T-228); sent again with the retry. Absent in marks older builds wrote. */
  clear?: string[];
}

const pendingKeyFor = (userId: string): string => `${PENDING_PREFIX}${userId}`;

const writePending = async (userId: string, entry: PendingSync): Promise<void> => {
  try {
    await storage.setItem(pendingKeyFor(userId), JSON.stringify(entry));
  } catch {
    // Best effort.
  }
};

const cleanClear = (raw: unknown): string[] => {
  if (!Array.isArray(raw)) return [];
  const keys = raw.filter((k): k is string => typeof k === 'string' && k.length > 0 && k.length <= MAX_KEY_LENGTH);
  return [...new Set(keys)].slice(0, MAX_CLEAR_KEYS);
};

let deviceTurn: Promise<unknown> = Promise.resolve();

/**
 * Runs device writes one block at a time, so a check and the writes it decides on are never split
 * by another change's writes (an older save's cleanup cannot delete a newer change's copy or mark).
 */
export function onDevice<T>(work: () => Promise<T>): Promise<T> {
  const run = deviceTurn.then(work, work);
  deviceTurn = run.catch(() => undefined);
  return run;
}

/**
 * Marks a new change pending, on top of the account stamp it started from (undefined: unknown).
 * `clear` is every paused key removed since the account last confirmed a save (the caller
 * accumulates them), so a retry never brings a removed value back.
 */
export async function markFilterSyncPending(
  userId: string,
  reset: boolean,
  base?: string | null,
  clear: readonly string[] = [],
): Promise<void> {
  const previous = await loadPendingSync(userId);
  const keys = reset ? [] : cleanClear(clear);
  await writePending(userId, { seq: (previous?.seq ?? 0) + 1, reset, base, ...(keys.length > 0 ? { clear: keys } : {}) });
}

/** An earlier save was confirmed while a newer change waits: the newer one now builds on that stamp. */
export async function rebasePendingSync(userId: string, base: string | null): Promise<void> {
  const current = await loadPendingSync(userId);
  if (current) await writePending(userId, { ...current, base });
}

export async function loadPendingSync(userId: string): Promise<PendingSync | null> {
  try {
    const raw = await storage.getItem(pendingKeyFor(userId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return null;
    const { seq, reset, base, clear } = parsed as Record<string, unknown>;
    if (typeof seq !== 'number' || !Number.isFinite(seq)) return null;
    const stamp = typeof base === 'string' || base === null ? base : undefined;
    const keys = cleanClear(clear);
    return {
      seq,
      reset: reset === true,
      ...(stamp !== undefined ? { base: stamp } : {}),
      ...(keys.length > 0 ? { clear: keys } : {}),
    };
  } catch {
    return null;
  }
}

export async function clearPendingSync(userId: string): Promise<void> {
  try {
    await storage.deleteItem(pendingKeyFor(userId));
  } catch {
    // Best effort.
  }
}
