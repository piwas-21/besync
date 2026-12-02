/**
 * Device writes of the filter copy and its pending mark run one block at a time, so a check and the
 * writes it decides on are never split by another change's writes: an older save's cleanup, or a
 * refused save, can never delete a newer change's copy or mark.
 */
import { clearPendingSync, rebasePendingSync } from './pendingSync';
import { clearFilterOverrides } from './storage';

let deviceTurn: Promise<unknown> = Promise.resolve();

export function onDevice<T>(work: () => Promise<T>): Promise<T> {
  const run = deviceTurn.then(work, work);
  deviceTurn = run.catch(() => undefined);
  return run;
}

/**
 * Ends an older change on the device. When it is still the newest (`isNewest`, read inside the
 * block), its copy and mark are deleted and this resolves true. Otherwise nothing is deleted; with
 * `rebaseTo` the newer change's mark builds on that confirmed stamp. Resolves false.
 */
export function settleOnDevice(userId: string, isNewest: () => boolean, rebaseTo?: string | null): Promise<boolean> {
  return onDevice(async () => {
    if (!isNewest()) {
      if (rebaseTo !== undefined) await rebasePendingSync(userId, rebaseTo);
      return false;
    }
    await clearFilterOverrides(userId);
    await clearPendingSync(userId);
    return true;
  });
}
