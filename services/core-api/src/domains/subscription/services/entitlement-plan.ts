/**
 * The pure half of the entitlement ledger (the model is in entitlement.service.ts): given rows and
 * a clock, decide what a grant, detach, attach or re-layout writes. No I/O and no mutation: the
 * writers in entitlement-layout.ts run a plan against the database one statement at a time, and
 * the batch reconcile (entitlement-reconcile-plan.ts) applies the very same plans to an in-memory
 * copy of the rows, so a rule exists exactly once.
 */

import type { Subscription } from '../../../../prisma/generated/prisma/client';
import { SubscriptionStatus, SubscriptionTier } from '../../../../prisma/generated/prisma/enums';
import type { PremiumProduct } from '../subscription.products';
import { DAY_MS, passRemainingMs } from '../subscription.utils';
import { LIVE_STATUSES } from './entitlement.types';
import type { GrantOutcome, Layout, Pass, PurchaseInput } from './entitlement.types';

/** Purchase order: creation time, then id (the same order loadLayout asks the database for). */
export const byPurchaseOrder = (a: Pass, b: Pass): number => byCreation(a.row, b.row);

export function byCreation(a: Subscription, b: Subscription): number {
  return a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1);
}

export const isLive = (row: Pick<Subscription, 'status'>): boolean =>
  LIVE_STATUSES.some((status) => status === row.status);

/** The user's live passes (any other row is ignored) with the time each has left. */
export function layoutOf(rows: readonly Subscription[], now: Date): Layout {
  const live = rows.filter(isLive).sort(byCreation);
  const frozen = live.find((r) => r.isFrozen);
  const frozenAt = frozen ? (frozen.frozenAt ?? now) : null;
  return { frozenAt, passes: live.map((row) => ({ row, remMs: passRemainingMs(row, now) })) };
}

/** What a pass with nothing left is set to; identical for every such pass. */
export interface ExpiredData {
  status: typeof SubscriptionStatus.EXPIRED;
  isFrozen: false;
  frozenAt: null;
  startDate: Date;
  endDate: Date;
  remainingDays: 0;
}

export function expiredData(base: Date): ExpiredData {
  return {
    status: SubscriptionStatus.EXPIRED,
    isFrozen: false,
    frozenAt: null,
    startDate: base,
    endDate: base,
    remainingDays: 0,
  };
}

export interface RelayPlan {
  userId: string;
  /** Set: paused layout (windows start there, expiry cleared); null: active layout. */
  frozenAt: Date | null;
  /** Rows that keep time, with their new values, in purchase order. */
  live: readonly Subscription[];
  /** Rows with nothing left, with their new values. */
  expired: readonly Subscription[];
  /** The values every expired row gets (what the single expiry statement writes). */
  expiredData: ExpiredData;
  /** The user's new aggregate. */
  user: { subscriptionTier: SubscriptionTier; subscriptionExpires: Date | null };
}

interface WindowStep {
  pass: Pass;
  /** Back-to-back window in ms; null for a pass with nothing left (it becomes EXPIRED). */
  window: { start: number; end: number } | null;
}

/** Lays the passes end to end from `start`, in the given order. */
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

/**
 * Re-lays `passes` back-to-back in purchase order (see relay in entitlement-layout.ts for the
 * rules): windows start at `frozenAt` when paused, else at `now`; passes with nothing left become
 * EXPIRED; the user's tier is the last live pass's, the expiry the end of the last window.
 */
export function planRelay(
  userId: string,
  passes: readonly Pass[],
  frozenAt: Date | null,
  now: Date
): RelayPlan {
  const base = frozenAt ?? now;
  const steps = planWindows([...passes].sort(byPurchaseOrder), base.getTime());
  const status = frozenAt ? SubscriptionStatus.FROZEN : SubscriptionStatus.ACTIVE;
  const expiredFields = expiredData(base);
  const expired = steps.flatMap((step) =>
    step.window ? [] : [{ ...step.pass.row, ...expiredFields }]
  );
  const live = steps.flatMap((step) =>
    step.window
      ? [
          {
            ...step.pass.row,
            startDate: new Date(step.window.start),
            endDate: new Date(step.window.end),
            remainingDays: Math.ceil(step.pass.remMs / DAY_MS),
            isFrozen: frozenAt !== null,
            frozenAt,
            status,
          },
        ]
      : []
  );
  const cursor = steps.reduce((end, step) => step.window?.end ?? end, base.getTime());
  const last = live.at(-1);
  return {
    userId,
    frozenAt,
    live,
    expired,
    expiredData: expiredFields,
    user: last
      ? { subscriptionTier: last.tier, subscriptionExpires: frozenAt ? null : new Date(cursor) }
      : { subscriptionTier: SubscriptionTier.FREE, subscriptionExpires: null },
  };
}

/** The new values of a pass taken out of its layout (REFUNDED loses its time, EXPIRED banks it). */
export interface DetachedRowData {
  status: SubscriptionStatus;
  isFrozen: false;
  frozenAt: null;
  startDate: Date;
  endDate: Date;
  remainingDays: number;
}

export interface DetachPlan {
  /** The time the pass still had left, measured on its own layout. */
  remMs: number;
  /** Re-lay of the rest of the sender's layout; null when the pass was not live. */
  relay: RelayPlan | null;
  rowData: DetachedRowData;
}

/**
 * Takes `row` out of `layout` (its owner's live passes) and gives it `status`:
 * REFUNDED loses its time; EXPIRED banks it in the window length (see passRemainingMs).
 */
export function planDetach(
  layout: Layout,
  row: Subscription,
  status: SubscriptionStatus,
  now: Date
): DetachPlan {
  const mine = layout.passes.find((p) => p.row.id === row.id);
  const remMs = mine ? mine.remMs : passRemainingMs(row, now);
  const banked = status === SubscriptionStatus.EXPIRED ? remMs : 0;
  return {
    remMs,
    relay: mine
      ? planRelay(
          row.userId,
          layout.passes.filter((p) => p.row.id !== row.id),
          layout.frozenAt,
          now
        )
      : null,
    rowData: {
      status,
      isFrozen: false,
      frozenAt: null,
      startDate: now,
      endDate: new Date(now.getTime() + banked),
      remainingDays: Math.ceil(banked / DAY_MS),
    },
  };
}

export interface AttachPlan {
  /** What the row is updated to before the layout is re-laid. */
  rowData: Partial<Subscription>;
  /** The row with `rowData` applied. */
  moved: Subscription;
  /** Re-lay of the receiver's layout; null when the pass has no time left (owner change only). */
  relay: RelayPlan | null;
}

/**
 * Puts `row` (with `remMs` left) into `userId`'s layout; with nothing left it only changes owner.
 * `layout` is the receiver's live passes BEFORE the row joins.
 */
export function planAttach(
  layout: Layout,
  row: Subscription,
  userId: string,
  remMs: number,
  now: Date
): AttachPlan {
  if (remMs <= 0) {
    const rowData = {
      userId,
      status: SubscriptionStatus.EXPIRED,
      isFrozen: false,
      frozenAt: null,
      startDate: now,
      endDate: now,
    };
    return { rowData, moved: { ...row, ...rowData }, relay: null };
  }
  const rowData = {
    userId,
    status: layout.frozenAt ? SubscriptionStatus.FROZEN : SubscriptionStatus.ACTIVE,
  };
  const moved = { ...row, ...rowData };
  return {
    rowData,
    moved,
    relay: planRelay(userId, [...layout.passes, { row: moved, remMs }], layout.frozenAt, now),
  };
}

/** Currency is stored only when it is a 3-letter code (upper-cased). */
function currencyData(currency: string | null | undefined): { currency?: string } {
  return currency?.length === 3 ? { currency: currency.toUpperCase() } : {};
}

/** The ledger row of a freshly purchased pass (the columns that are not database defaults). */
export function newPassData(
  userId: string,
  product: PremiumProduct,
  input: PurchaseInput,
  now: Date
) {
  return {
    userId,
    tier: product.tier,
    startDate: now,
    endDate: now,
    totalDays: product.days,
    remainingDays: product.days,
    store: input.store,
    productId: product.productId,
    storeTransactionId: input.transactionId,
    environment: input.environment,
    status: SubscriptionStatus.ACTIVE,
    amount: input.amount ?? null,
    ...currencyData(input.currency),
  };
}

/** Lays a new pass after the live passes of the receiver's layout (a paused user stays paused). */
export function planAppend(
  layout: Layout,
  row: Subscription,
  product: PremiumProduct,
  now: Date
): RelayPlan {
  return planRelay(
    row.userId,
    [...layout.passes, { row, remMs: product.days * DAY_MS }],
    layout.frozenAt,
    now
  );
}

/** What is known about a purchase when deciding whether it is granted. */
export interface GrantFacts {
  product: PremiumProduct | null;
  hasRow: boolean;
  userExists: boolean;
  /** A refund arrived before we could attribute it to a user. */
  pendingRefund: boolean;
  /** The permanent "this store transaction was granted" marker exists. */
  grantedMarker: boolean;
}

/** Why a purchase is granted or not; the first rule that applies wins. */
export function decideGrant(facts: GrantFacts): GrantOutcome {
  if (!facts.product) return 'unknown_product';
  // Also true for a refund that arrived first (zero-day REFUNDED row): never granted.
  if (facts.hasRow) return 'duplicate';
  if (!facts.userExists) return 'unknown_user';
  if (facts.pendingRefund) return 'refunded';
  // Granted before (even if that account and its rows are gone by now): never grant twice.
  if (facts.grantedMarker) return 'duplicate';
  return 'granted';
}
