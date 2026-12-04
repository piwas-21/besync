/**
 * The set-based writes of a reconcile plan (see entitlement-reconcile-plan.ts): a fixed number of
 * statements however many purchases were restored. Must run inside prisma.$transaction.
 *
 * Dates go in as ISO text cast to `timestamp`: the columns are `timestamp(3)` without zone and
 * Prisma stores UTC, and the `Z` of the text is ignored by that cast, so the stored value is the
 * UTC time. A nullable timestamp travels as text with '' for NULL (NULLIF turns it back), so no
 * array holds a NULL. `updated_at` is set explicitly because the client-side @updatedAt does not
 * apply to raw SQL.
 */

import type { Subscription } from '../../../../prisma/generated/prisma/client';
import { grantedMarkerData } from './entitlement-markers';
import type { ReconcilePlan, UserAggregate } from './entitlement-reconcile-plan';
import type { EntitlementTx } from './entitlement.types';

/** Inserts the new rows with their final values and explicit ids and creation times. */
async function insertRows(tx: EntitlementTx, rows: readonly Subscription[]): Promise<void> {
  if (rows.length === 0) return;
  await tx.subscription.createMany({
    data: rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      tier: row.tier,
      startDate: row.startDate,
      endDate: row.endDate,
      autoRenewalEnabled: row.autoRenewalEnabled,
      totalDays: row.totalDays,
      usedDays: row.usedDays,
      remainingDays: row.remainingDays,
      isFrozen: row.isFrozen,
      frozenAt: row.frozenAt,
      freezeCount: row.freezeCount,
      maxFreezes: row.maxFreezes,
      store: row.store,
      productId: row.productId,
      storeTransactionId: row.storeTransactionId,
      environment: row.environment,
      status: row.status,
      amount: row.amount,
      currency: row.currency,
      createdAt: row.createdAt,
    })),
  });
}

/**
 * Updates every changed row to its final owner, status, freeze state and window in ONE statement
 * (per-row values as parallel arrays through unnest). A missing row is an error, not a no-op.
 */
async function updateRows(tx: EntitlementTx, rows: readonly Subscription[]): Promise<void> {
  if (rows.length === 0) return;
  const ids = rows.map((row) => row.id);
  const userIds = rows.map((row) => row.userId);
  const statuses = rows.map((row) => row.status);
  const frozen = rows.map((row) => row.isFrozen);
  const frozenAts = rows.map((row) => row.frozenAt?.toISOString() ?? '');
  const starts = rows.map((row) => row.startDate.toISOString());
  const ends = rows.map((row) => row.endDate.toISOString());
  const remainingDays = rows.map((row) => row.remainingDays);
  const updatedAt = new Date().toISOString();
  const updated =
    await tx.$executeRaw`UPDATE subscriptions AS s SET user_id = v.user_id, status = v.status::"SubscriptionStatus", is_frozen = v.is_frozen, frozen_at = NULLIF(v.frozen_at, '')::timestamp, start_date = v.start_date, end_date = v.end_date, remaining_days = v.remaining_days, updated_at = ${updatedAt}::timestamp FROM unnest(${ids}::uuid[], ${userIds}::uuid[], ${statuses}::text[], ${frozen}::boolean[], ${frozenAts}::text[], ${starts}::timestamp[], ${ends}::timestamp[], ${remainingDays}::int[]) AS v(id, user_id, status, is_frozen, frozen_at, start_date, end_date, remaining_days) WHERE s.id = v.id`;
  if (updated !== ids.length) {
    throw new Error(`reconcile updated ${updated} of ${ids.length} passes`);
  }
}

/** Updates the tier and expiry of every re-laid user in ONE statement. */
async function updateUsers(tx: EntitlementTx, users: readonly UserAggregate[]): Promise<void> {
  if (users.length === 0) return;
  const ids = users.map((user) => user.userId);
  const tiers = users.map((user) => user.subscriptionTier);
  const expires = users.map((user) => user.subscriptionExpires?.toISOString() ?? '');
  const updatedAt = new Date().toISOString();
  const updated =
    await tx.$executeRaw`UPDATE users AS u SET subscription_tier = v.tier::"SubscriptionTier", subscription_expires_at = NULLIF(v.expires, '')::timestamp, updated_at = ${updatedAt}::timestamp FROM unnest(${ids}::uuid[], ${tiers}::text[], ${expires}::text[]) AS v(id, tier, expires) WHERE u.id = v.id`;
  if (updated !== ids.length) {
    throw new Error(`reconcile updated ${updated} of ${ids.length} users`);
  }
}

/** Writes markers, new rows, changed rows and user aggregates: four statements at most. */
export async function writeReconcilePlan(tx: EntitlementTx, plan: ReconcilePlan): Promise<void> {
  if (plan.markers.length > 0) {
    await tx.paymentWebhookEvent.createMany({
      data: plan.markers.map((marker) => grantedMarkerData(marker.transactionId, marker.userId)),
    });
  }
  await insertRows(tx, plan.newRows);
  await updateRows(tx, plan.changedRows);
  await updateUsers(tx, plan.users);
}
