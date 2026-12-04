/*
 * TEST-ONLY COPY of the one-at-a-time implementation as of commit 3af8dbd (before the reconcile was
 * rewritten as a planned batch). Only the import paths differ. reconcile-equivalence.int-spec.ts
 * runs it next to the real code on the same data to prove both leave the same ledger behind.
 * Do not import it from src/ and do not "fix" it: it is the reference.
 */
/**
 * Lays a user's live passes back-to-back (see the model in entitlement.service.ts).
 * Every function takes `tx` and must be called inside prisma.$transaction, with the user's row
 * lock already held.
 */

import type { Subscription } from '../../../prisma/generated/prisma/client';
import { SubscriptionStatus, SubscriptionTier } from '../../../prisma/generated/prisma/enums';
import { DAY_MS, passRemainingMs } from '../../../src/domains/subscription/subscription.utils';
import {
  EntitlementTx,
  LIVE_STATUSES,
  Layout,
  Pass,
} from '../../../src/domains/subscription/services/entitlement.types';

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
  const plan = planWindows([...passes].sort(byPurchaseOrder), base.getTime());
  // Passes with no time left all get the same EXPIRED data, so they go in one statement.
  const expiredIds = plan.filter((step) => !step.window).map((step) => step.pass.row.id);
  if (expiredIds.length > 0) {
    await tx.subscription.updateMany({
      where: { id: { in: expiredIds } },
      data: expiredData(base),
    });
  }
  const live = plan.filter((step): step is LiveStep => step.window !== null);
  const kept = await writeLiveWindows(tx, live, frozenAt);
  const cursor = plan.reduce((end, step) => step.window?.end ?? end, base.getTime());

  const last = kept.at(-1);
  await tx.user.update({
    where: { id: userId },
    data: last
      ? { subscriptionTier: last.tier, subscriptionExpires: frozenAt ? null : new Date(cursor) }
      : { subscriptionTier: SubscriptionTier.FREE, subscriptionExpires: null },
  });
  return kept;
}

interface WindowStep {
  pass: Pass;
  /** Back-to-back window in ms; null for a pass with nothing left (it becomes EXPIRED). */
  window: { start: number; end: number } | null;
}

type LiveStep = WindowStep & { window: { start: number; end: number } };

/** Lays the passes end to end from `start`, in the given order. Pure: no writes. */
function planWindows(passes: readonly Pass[], start: number): WindowStep[] {
  return passes.reduce<{ cursor: number; steps: WindowStep[] }>(
    ({ cursor, steps }, pass) =>
      pass.remMs <= 0
        ? { cursor, steps: [...steps, { pass, window: null }] }
        : {
            cursor: cursor + pass.remMs,
            steps: [...steps, { pass, window: { start: cursor, end: cursor + pass.remMs } }],
          },
    { cursor: start, steps: [] }
  ).steps;
}

/** What a pass with nothing left is set to; identical for every such pass. */
function expiredData(base: Date) {
  return {
    status: SubscriptionStatus.EXPIRED,
    isFrozen: false,
    frozenAt: null,
    startDate: base,
    endDate: base,
    remainingDays: 0,
  };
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
  live: readonly LiveStep[],
  frozenAt: Date | null
): Promise<Subscription[]> {
  if (live.length === 0) return [];
  const ids = live.map((step) => step.pass.row.id);
  const starts = live.map((step) => new Date(step.window.start).toISOString());
  const ends = live.map((step) => new Date(step.window.end).toISOString());
  const remainingDays = live.map((step) => Math.ceil(step.pass.remMs / DAY_MS));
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
