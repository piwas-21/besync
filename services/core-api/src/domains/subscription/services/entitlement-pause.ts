/**
 * Pause / resume (Flex Premium) and the per-user pause log (EntitlementService.pause, resume,
 * pausesUsed, pauseCount). The *Locked functions expect the caller to hold the user's row lock
 * inside prisma.$transaction.
 */

import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import { freezeAllowance } from '../subscription.utils';
import { loadLayout, relay } from './entitlement-layout';
import { PAUSE_EVENT_TYPE, pauseLogKey } from './entitlement-markers';
import type { EntitlementTx } from './entitlement.types';

type PauseLogDb = Pick<PrismaService, 'paymentWebhookEvent'>;
type PassFreezes = ReadonlyArray<{ freezeCount?: number | null; maxFreezes: number }>;

/** Number of consecutive pause-log ids found for the user (1..cap), read in one query. */
export async function countPausesUsed(
  db: PauseLogDb,
  userId: string,
  cap: number
): Promise<number> {
  if (cap < 1) return 0;
  const ids = Array.from({ length: cap }, (_, i) => pauseLogKey(userId, i + 1));
  const entries = await db.paymentWebhookEvent.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });
  const found = new Set(entries.map((entry) => entry.id));
  const firstGap = ids.findIndex((id) => !found.has(id));
  return firstGap === -1 ? ids.length : firstGap;
}

/** The log wins; with an empty log the legacy max Subscription.freezeCount is the count. */
export async function countPauses(
  db: PauseLogDb,
  userId: string,
  rows: PassFreezes
): Promise<{ used: number; legacy: number }> {
  const logged = await countPausesUsed(db, userId, freezeAllowance(0, rows).max);
  if (logged > 0) return { used: logged, legacy: 0 };
  const legacy = rows.reduce((m, r) => Math.max(m, r.freezeCount ?? 0), 0);
  return { used: legacy, legacy };
}

/** Freezes every live pass of a user whose row lock is held, and logs the pause. */
export async function pauseLocked(tx: EntitlementTx, userId: string, now: Date): Promise<void> {
  const layout = await loadLayout(tx, userId, now);
  if (layout.frozenAt) {
    throw new ConflictException('Your Premium is already paused');
  }
  const live = layout.passes.filter((p) => p.remMs > 0);
  if (live.length === 0) {
    throw new ConflictException('You have no active Premium to pause');
  }

  const passRows = await tx.subscription.findMany({ where: { userId } });
  const { used, legacy } = await countPauses(tx, userId, passRows);
  const allowance = freezeAllowance(used, passRows);
  if (allowance.left <= 0) {
    throw new ConflictException('You have used all your pauses');
  }

  // Re-lay from now with everything frozen: the windows now hold the saved time exactly.
  await relay(tx, userId, layout.passes, now, now);
  // Logged for the user (not on a pass): it stays with them whatever happens to their passes.
  // The id is unique per (user, n), so a double count is impossible even without the lock.
  // The legacy per-pass count (if any) is written into the log first, so the count never drops.
  // One statement: the ids are distinct and the whole batch lives or dies with the transaction.
  if (legacy > 0) {
    await tx.paymentWebhookEvent.createMany({
      data: Array.from({ length: legacy }, (_, i) => ({
        id: pauseLogKey(userId, i + 1),
        type: PAUSE_EVENT_TYPE,
        appUserId: userId,
      })),
    });
  }
  await tx.paymentWebhookEvent.create({
    data: { id: pauseLogKey(userId, used + 1), type: PAUSE_EVENT_TYPE, appUserId: userId },
  });
}

/** Resumes a paused user whose row lock is held: the passes are re-laid from now. */
export async function resumeLocked(tx: EntitlementTx, userId: string, now: Date): Promise<void> {
  const layout = await loadLayout(tx, userId, now);
  if (!layout.frozenAt) {
    throw new ConflictException('Your Premium is not paused');
  }
  await relay(tx, userId, layout.passes, null, now);
}
