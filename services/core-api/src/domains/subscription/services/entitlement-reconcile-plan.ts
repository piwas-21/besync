/**
 * The pure core of the restore / transfer of purchases (see entitlement-reconcile.ts for the
 * shell that loads the facts and writes the result). Each purchase is applied, in purchase order,
 * to an in-memory copy of the ledger rows with the SAME planners the one-at-a-time writers use
 * (planRelay, planDetach, planAttach, planAppend, decideGrant), so a grant or move reads the
 * layout the previous one produced, exactly as before, but nothing here touches the database.
 * Immutable: every step returns a new state.
 */

import type { Subscription } from '../../../../prisma/generated/prisma/client';
import { SubscriptionStatus, SubscriptionTier } from '../../../../prisma/generated/prisma/enums';
import { getPremiumProduct } from '../subscription.products';
import { passRemainingMs } from '../subscription.utils';
import {
  byCreation,
  decideGrant,
  layoutOf,
  newPassData,
  planAppend,
  planAttach,
  planDetach,
} from './entitlement-plan';
import type { RelayPlan } from './entitlement-plan';
import { PurchaseOwnerChangedError } from './entitlement.types';
import type { RevenueCatPurchase } from './revenuecat.client';

export type ReconcileAction = 'grant' | 'move' | 'reclaim' | 'none';

/**
 * What a purchase needs, given the ledger row of its transaction (null: none yet). Throws the
 * retryable PurchaseOwnerChangedError when the pass belongs to a user whose lock we do not hold.
 */
export function decideReconcile(
  row: Subscription | null,
  userId: string,
  held: ReadonlySet<string>,
  now: Date
): ReconcileAction {
  if (!row) return 'grant';
  if (row.status === SubscriptionStatus.REFUNDED) return 'none';
  const sameOwnerReclaim =
    row.userId === userId &&
    row.status === SubscriptionStatus.EXPIRED &&
    passRemainingMs(row, now) > 0;
  if (row.userId === userId && !sameOwnerReclaim) return 'none';
  if (!held.has(row.userId)) throw new PurchaseOwnerChangedError();
  return sameOwnerReclaim ? 'reclaim' : 'move';
}

/** A permanent "this store transaction was granted" marker to write. */
export interface GrantedMarker {
  transactionId: string;
  userId: string;
}

export interface UserAggregate {
  userId: string;
  subscriptionTier: SubscriptionTier;
  subscriptionExpires: Date | null;
}

export interface ReconcileInput {
  userId: string;
  purchases: readonly RevenueCatPurchase[];
  now: Date;
  /** Ledger rows read after the locks: the purchases' rows and the live rows of their owners. */
  rows: readonly Subscription[];
  targetExists: boolean;
  /** Transactions with a "refunded before known" marker. */
  refundedTransactions: ReadonlySet<string>;
  /** Transactions with a "granted" marker. */
  grantedTransactions: ReadonlySet<string>;
  /** Users whose row lock this transaction holds. */
  held: ReadonlySet<string>;
  /** Ids for the rows a grant creates, consumed in order (client-generated, so they are known). */
  newIds: readonly string[];
  /** createdAt (ms) of the first created row; each next one is exactly 1 ms later. */
  createdAtStart: number;
}

export interface ReconcilePlan {
  granted: number;
  moved: number;
  /** Rows to insert, in purchase order, with their final values. */
  newRows: readonly Subscription[];
  /** Existing rows to update, with their final values. */
  changedRows: readonly Subscription[];
  markers: readonly GrantedMarker[];
  /** Final aggregate of every user whose layout was re-laid (and only those). */
  users: readonly UserAggregate[];
  warnings: readonly string[];
}

interface FoldState {
  rows: ReadonlyMap<string, Subscription>;
  byTransaction: ReadonlyMap<string, string>;
  users: ReadonlyMap<string, UserAggregate>;
  dirty: ReadonlySet<string>;
  created: readonly string[];
  markers: readonly GrantedMarker[];
  warnings: readonly string[];
  granted: number;
  moved: number;
}

/** Columns the database fills in for a new pass row (see model Subscription). */
const ROW_DEFAULTS = {
  autoRenewalEnabled: false,
  usedDays: 0,
  isFrozen: false,
  frozenAt: null,
  freezeCount: 0,
  maxFreezes: 5,
  amount: null,
  currency: 'EUR',
};

function initialState(rows: readonly Subscription[]): FoldState {
  return {
    rows: new Map(rows.map((row) => [row.id, row])),
    byTransaction: new Map(rows.map((row) => [row.storeTransactionId, row.id])),
    users: new Map(),
    dirty: new Set(),
    created: [],
    markers: [],
    warnings: [],
    granted: 0,
    moved: 0,
  };
}

/** Writes rows into the state and marks them as changed. */
function put(state: FoldState, rows: readonly Subscription[]): FoldState {
  return {
    ...state,
    rows: new Map([...state.rows, ...rows.map((row) => [row.id, row] as const)]),
    byTransaction: new Map([
      ...state.byTransaction,
      ...rows.map((row) => [row.storeTransactionId, row.id] as const),
    ]),
    dirty: new Set([...state.dirty, ...rows.map((row) => row.id)]),
  };
}

/** A re-layout: its rows and the user's new aggregate (the last one per user wins). */
function applyRelay(state: FoldState, plan: RelayPlan): FoldState {
  const written = put(state, [...plan.expired, ...plan.live]);
  return {
    ...written,
    users: new Map([...written.users, [plan.userId, { userId: plan.userId, ...plan.user }]]),
  };
}

const rowsOfUser = (state: FoldState, userId: string): Subscription[] =>
  [...state.rows.values()].filter((row) => row.userId === userId);

const layoutFor = (state: FoldState, userId: string, now: Date) =>
  layoutOf(rowsOfUser(state, userId), now);

/** Moves a pass to `input.userId` with the time it has left; the sender's layout is re-laid. */
function moveStep(state: FoldState, input: ReconcileInput, row: Subscription): FoldState {
  const { userId, now } = input;
  // Measured on the sender's own layout (from frozenAt when the sender is paused).
  const detach = planDetach(
    layoutFor(state, row.userId, now),
    row,
    SubscriptionStatus.EXPIRED,
    now
  );
  const detached = { ...row, ...detach.rowData };
  const sender = put(detach.relay ? applyRelay(state, detach.relay) : state, [detached]);
  const counted = { ...sender, moved: sender.moved + 1 };
  if (!input.targetExists) {
    const warning = `Transfer target ${userId} not found; pass ${row.id} stays revoked`;
    return { ...counted, warnings: [...counted.warnings, warning] };
  }
  return attachStep(counted, input, detached, detach.remMs);
}

/** Gives a revoked pass (with `remMs` left) to `input.userId`. */
function attachStep(
  state: FoldState,
  input: ReconcileInput,
  row: Subscription,
  remMs: number
): FoldState {
  const attach = planAttach(
    layoutFor(state, input.userId, input.now),
    row,
    input.userId,
    remMs,
    input.now
  );
  const moved = put(state, [attach.moved]);
  return attach.relay ? applyRelay(moved, attach.relay) : moved;
}

/** Grants a purchase without a ledger row, unless a rule of decideGrant says otherwise. */
function grantStep(state: FoldState, input: ReconcileInput, purchase: RevenueCatPurchase) {
  const { transactionId } = purchase;
  const product = getPremiumProduct(purchase.productId);
  const outcome = decideGrant({
    product,
    hasRow: false,
    userExists: input.targetExists,
    pendingRefund: input.refundedTransactions.has(transactionId),
    grantedMarker: input.grantedTransactions.has(transactionId),
  });
  if (outcome !== 'granted' || !product) return state;

  const slot = state.created.length;
  const id = input.newIds[slot];
  if (id === undefined) throw new Error('reconcile ran out of ids for new passes');
  const data = newPassData(input.userId, product, purchase, input.now);
  const row: Subscription = {
    ...ROW_DEFAULTS,
    ...data,
    amount: null,
    id,
    createdAt: new Date(input.createdAtStart + slot),
    updatedAt: input.now,
  };
  const layout = layoutFor(state, input.userId, input.now);
  const created = applyRelay(put(state, [row]), planAppend(layout, row, product, input.now));
  return {
    ...created,
    created: [...created.created, id],
    markers: [...created.markers, { transactionId, userId: input.userId }],
    granted: created.granted + 1,
  };
}

function purchaseStep(input: ReconcileInput) {
  return (state: FoldState, purchase: RevenueCatPurchase): FoldState => {
    const id = state.byTransaction.get(purchase.transactionId);
    const row = (id && state.rows.get(id)) || null;
    switch (decideReconcile(row, input.userId, input.held, input.now)) {
      case 'grant':
        return grantStep(state, input, purchase);
      case 'move':
        return moveStep(state, input, row!);
      case 'reclaim':
        // Revoked by a transfer, now reclaimed by the same user: give the banked time back.
        return {
          ...attachStep(state, input, row!, passRemainingMs(row!, input.now)),
          moved: state.moved + 1,
        };
      default:
        return state;
    }
  };
}

/**
 * Applies every purchase to `userId`, in the order they were bought (stable for equal times),
 * and returns what to write. A transaction that appears twice is applied twice, against the rows
 * the first time produced, exactly like the one-at-a-time walk: the second is then a no-op.
 * Throws PurchaseOwnerChangedError before anything is written.
 */
export function foldReconcile(input: ReconcileInput): ReconcilePlan {
  const inPurchaseOrder = [...input.purchases].sort(
    (a, b) => a.purchasedAt.getTime() - b.purchasedAt.getTime()
  );
  const end = inPurchaseOrder.reduce(purchaseStep(input), initialState(input.rows));
  const rowsOf = (ids: Iterable<string>) => [...ids].flatMap((id) => end.rows.get(id) ?? []);
  const changed = [...end.dirty].filter((id) => !end.created.includes(id));
  return {
    granted: end.granted,
    moved: end.moved,
    newRows: rowsOf(end.created),
    changedRows: rowsOf(changed).sort(byCreation),
    markers: end.markers,
    users: [...end.users.values()].sort((a, b) => (a.userId < b.userId ? -1 : 1)),
    warnings: end.warnings,
  };
}
