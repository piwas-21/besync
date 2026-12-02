/**
 * Lays a user's live passes back-to-back (see the model in entitlement.service.ts).
 * Every function takes `tx` and must be called inside prisma.$transaction, with the user's row
 * lock already held.
 */

import type { Subscription } from '../../../../prisma/generated/prisma/client';
import { SubscriptionStatus, SubscriptionTier } from '../../../../prisma/generated/prisma/enums';
import { DAY_MS, passRemainingMs } from '../subscription.utils';
import { EntitlementTx, LIVE_STATUSES, Layout, Pass } from './entitlement.types';

const byPurchaseOrder = (a: Pass, b: Pass): number =>
  a.row.createdAt.getTime() - b.row.createdAt.getTime() || (a.row.id < b.row.id ? -1 : 1);

/** Loads the user's live passes with the time each has left. */
export async function loadLayout(tx: EntitlementTx, userId: string, now: Date): Promise<Layout> {
  const live = await tx.subscription.findMany({
    where: { userId, status: { in: LIVE_STATUSES } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  const frozen = live.find((r) => r.isFrozen);
  const frozenAt = frozen ? (frozen.frozenAt ?? now) : null;
  const passes = live.map((row) => ({ row, remMs: passRemainingMs(row, now) }));
  return { frozenAt, passes };
}

/**
 * Re-lays `passes` back-to-back in purchase order and updates the user's aggregate.
 * `frozenAt` set: paused layout (windows start there, expiry cleared); null: active layout
 * (windows start at `now`, expiry = end of the last pass). Passes with nothing left become
 * EXPIRED. Returns the rows that stay live.
 */
export async function relay(
  tx: EntitlementTx,
  userId: string,
  passes: Pass[],
  frozenAt: Date | null,
  now: Date
): Promise<Subscription[]> {
  const base = frozenAt ?? now;
  let cursor = base.getTime();
  const kept: Subscription[] = [];

  for (const pass of [...passes].sort(byPurchaseOrder)) {
    if (pass.remMs <= 0) {
      await tx.subscription.update({
        where: { id: pass.row.id },
        data: {
          status: SubscriptionStatus.EXPIRED,
          isFrozen: false,
          frozenAt: null,
          startDate: base,
          endDate: base,
          remainingDays: 0,
        },
      });
      continue;
    }
    const startDate = new Date(cursor);
    cursor += pass.remMs;
    kept.push(
      await tx.subscription.update({
        where: { id: pass.row.id },
        data: {
          startDate,
          endDate: new Date(cursor),
          remainingDays: Math.ceil(pass.remMs / DAY_MS),
          isFrozen: frozenAt !== null,
          frozenAt,
          status: frozenAt ? SubscriptionStatus.FROZEN : SubscriptionStatus.ACTIVE,
        },
      })
    );
  }

  const last = kept[kept.length - 1];
  await tx.user.update({
    where: { id: userId },
    data: last
      ? { subscriptionTier: last.tier, subscriptionExpires: frozenAt ? null : new Date(cursor) }
      : { subscriptionTier: SubscriptionTier.FREE, subscriptionExpires: null },
  });
  return kept;
}

/**
 * Takes a pass out of its user's layout and gives it `status`:
 * REFUNDED loses its time; EXPIRED banks it in the window length (see passRemainingMs).
 * Returns the time the pass still had left.
 */
export async function detachRow(
  tx: EntitlementTx,
  row: Subscription,
  status: SubscriptionStatus,
  now: Date
): Promise<number> {
  const layout = await loadLayout(tx, row.userId, now);
  const mine = layout.passes.find((p) => p.row.id === row.id);
  const remMs = mine ? mine.remMs : passRemainingMs(row, now);

  if (mine) {
    await relay(
      tx,
      row.userId,
      layout.passes.filter((p) => p.row.id !== row.id),
      layout.frozenAt,
      now
    );
  }

  const banked = status === SubscriptionStatus.EXPIRED ? remMs : 0;
  await tx.subscription.update({
    where: { id: row.id },
    data: {
      status,
      isFrozen: false,
      frozenAt: null,
      startDate: now,
      endDate: new Date(now.getTime() + banked),
      remainingDays: Math.ceil(banked / DAY_MS),
    },
  });
  return remMs;
}

/**
 * Puts a pass (with `remMs` left) into `userId`'s layout; with nothing left it only changes owner.
 * Precondition: the caller already holds the lock of `userId`.
 */
export async function attachRow(
  tx: EntitlementTx,
  row: Subscription,
  userId: string,
  remMs: number,
  now: Date
): Promise<void> {
  if (remMs <= 0) {
    await tx.subscription.update({
      where: { id: row.id },
      data: {
        userId,
        status: SubscriptionStatus.EXPIRED,
        isFrozen: false,
        frozenAt: null,
        startDate: now,
        endDate: now,
      },
    });
    return;
  }

  const layout = await loadLayout(tx, userId, now);
  const moved = await tx.subscription.update({
    where: { id: row.id },
    data: {
      userId,
      status: layout.frozenAt ? SubscriptionStatus.FROZEN : SubscriptionStatus.ACTIVE,
    },
  });
  await relay(tx, userId, [...layout.passes, { row: moved, remMs }], layout.frozenAt, now);
}
