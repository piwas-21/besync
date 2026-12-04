/**
 * Lays a user's live passes back-to-back (see the model in entitlement.service.ts).
 * Every function takes `tx` and must be called inside prisma.$transaction, with the user's row
 * lock already held. The decisions are pure and live in entitlement-plan.ts; this file loads the
 * rows, asks for a plan and writes it.
 */

import type { Subscription } from '../../../../prisma/generated/prisma/client';
import { SubscriptionStatus } from '../../../../prisma/generated/prisma/enums';
import { layoutOf, planAttach, planDetach, planRelay } from './entitlement-plan';
import type { RelayPlan } from './entitlement-plan';
import { EntitlementTx, LIVE_STATUSES, Layout, Pass } from './entitlement.types';

/** Loads the user's live passes with the time each has left. */
export async function loadLayout(tx: EntitlementTx, userId: string, now: Date): Promise<Layout> {
  const live = await tx.subscription.findMany({
    where: { userId, status: { in: LIVE_STATUSES } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  return layoutOf(live, now);
}

/**
 * Re-lays `passes` back-to-back in purchase order and updates the user's aggregate.
 * `frozenAt` set: paused layout (windows start there, expiry cleared); null: active layout
 * (windows start at `now`, expiry = end of the last pass). Passes with nothing left become
 * EXPIRED. Returns the rows that stay live.
 */
export function relay(
  tx: EntitlementTx,
  userId: string,
  passes: Pass[],
  frozenAt: Date | null,
  now: Date
): Promise<Subscription[]> {
  return writeRelay(tx, planRelay(userId, passes, frozenAt, now));
}

/** Writes a re-layout: the expired passes, the live windows, then the user's aggregate. */
export async function writeRelay(tx: EntitlementTx, plan: RelayPlan): Promise<Subscription[]> {
  // Passes with no time left all get the same EXPIRED data, so they go in one statement.
  if (plan.expired.length > 0) {
    await tx.subscription.updateMany({
      where: { id: { in: plan.expired.map((row) => row.id) } },
      data: plan.expiredData,
    });
  }
  const kept = await writeLiveWindows(tx, plan.live, plan.frozenAt);
  await tx.user.update({ where: { id: plan.userId }, data: plan.user });
  return kept;
}

/**
 * Gives every live pass its own window in ONE statement (a transaction runs on one connection, so
 * the passes cannot be updated in parallel, and a statement per pass would be one round trip each).
 * The per-pass values (window and days left) come in as parallel arrays through unnest; what is
 * the same for all of them (frozen flag, frozen-at, status) are plain parameters. Dates go in as
 * ISO text cast to `timestamp`: the columns are `timestamp(3)` without zone and Prisma stores UTC,
 * and the `Z` of the text is ignored by that cast, so the stored value is the UTC time.
 * `updated_at` is set here because the client-side @updatedAt does not apply to raw SQL.
 * Returns the updated rows in plan order.
 */
async function writeLiveWindows(
  tx: EntitlementTx,
  live: readonly Subscription[],
  frozenAt: Date | null
): Promise<Subscription[]> {
  if (live.length === 0) return [];
  const ids = live.map((row) => row.id);
  const starts = live.map((row) => row.startDate.toISOString());
  const ends = live.map((row) => row.endDate.toISOString());
  const remainingDays = live.map((row) => row.remainingDays);
  const isFrozen = frozenAt !== null;
  const frozenAtText = frozenAt ? frozenAt.toISOString() : null;
  const status = isFrozen ? SubscriptionStatus.FROZEN : SubscriptionStatus.ACTIVE;
  const updatedAt = new Date().toISOString();
  const updated =
    await tx.$executeRaw`UPDATE subscriptions AS s SET start_date = v.start_date, end_date = v.end_date, remaining_days = v.remaining_days, is_frozen = ${isFrozen}, frozen_at = ${frozenAtText}::timestamp, status = ${status}::"SubscriptionStatus", updated_at = ${updatedAt}::timestamp FROM unnest(${ids}::uuid[], ${starts}::timestamp[], ${ends}::timestamp[], ${remainingDays}::int[]) AS v(id, start_date, end_date, remaining_days) WHERE s.id = v.id`;
  // Like a per-row update, a missing pass row is an error, not a silent no-op.
  if (updated !== ids.length) {
    throw new Error(`relay updated ${updated} of ${ids.length} live passes`);
  }
  const rows = new Map(
    (await tx.subscription.findMany({ where: { id: { in: ids } } })).map((row) => [row.id, row])
  );
  return ids.flatMap((id) => rows.get(id) ?? []);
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
  const plan = planDetach(await loadLayout(tx, row.userId, now), row, status, now);
  if (plan.relay) await writeRelay(tx, plan.relay);
  await tx.subscription.update({ where: { id: row.id }, data: plan.rowData });
  return plan.remMs;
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
  // The layout is read before the row joins it (a revoked pass is not live yet).
  const layout = remMs > 0 ? await loadLayout(tx, userId, now) : { frozenAt: null, passes: [] };
  const plan = planAttach(layout, row, userId, remMs, now);
  await tx.subscription.update({ where: { id: row.id }, data: plan.rowData });
  if (plan.relay) await writeRelay(tx, plan.relay);
}
