/**
 * The refund race of the batched reconcile on a real PostgreSQL: the facts (ledger rows, refund
 * markers) must be read AFTER the advisory locks. A refund that holds the transaction's advisory
 * lock and commits its marker while the reconcile waits must be seen, and the purchase not granted.
 */

import { pendingRefundKey } from '../../src/domains/subscription/services/entitlement-markers';
import { describeDb, insertUser, waitFor, type IntegrationDb } from './db';
import { runNew, uid, type Spec } from './equivalence-harness';

describeDb('reconcile refund race (real PostgreSQL)', (db: IntegrationDb) => {
  it('does not grant a purchase whose refund marker commits while the reconcile waits for the advisory lock', async () => {
    await insertUser(db, uid(2));
    const spec: Spec = {
      users: [],
      rows: [],
      markers: [],
      target: 2,
      purchases: [
        { txn: 'tx-race', product: 'premium_1m', day: 1 },
        { txn: 'tx-fine', product: 'premium_1m', day: 2 },
      ],
    };
    const refund = await db.client();
    const observer = await db.client();
    const key = pendingRefundKey('tx-race');
    await refund.query('BEGIN');
    await refund.query('SELECT pg_advisory_xact_lock(hashtext($1))', [key]);
    await refund.query(
      "INSERT INTO payment_webhook_events (id, type, app_user_id) VALUES ($1, 'PENDING_REFUND', NULL)",
      [key]
    );

    const restore = runNew(db, spec);
    await waitFor('the reconcile to wait for the advisory lock', async () => {
      const { rows } = await observer.query(
        "SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND NOT granted"
      );
      return rows.length > 0;
    });
    await refund.query('COMMIT');

    await expect(restore).resolves.toEqual({ granted: 1, moved: 0 });
    const rows = await db.prisma.subscription.findMany();
    expect(rows.map((r) => r.storeTransactionId)).toEqual(['tx-fine']);
    const markers = await db.prisma.paymentWebhookEvent.findMany({ orderBy: { id: 'asc' } });
    expect(markers.map((m) => m.id)).toEqual([key, 'txn:tx-fine']);
  });
});
