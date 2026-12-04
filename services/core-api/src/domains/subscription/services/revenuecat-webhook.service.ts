/**
 * RevenueCat Webhook Service
 *
 * Handles RevenueCat events for non-renewing premium passes:
 * - NON_RENEWING_PURCHASE: stack the pass onto the user's expiry
 * - CANCELLATION: refund (for non-renewing purchases) removes the pass
 * - TRANSFER: reconcile the affected users against RevenueCat (REST)
 * - TEST: acknowledged; every other type is a no-op (200)
 *
 * Idempotency: every processed event id is stored in PaymentWebhookEvent in the same
 * transaction as its effects, and purchases are additionally unique by store transaction id.
 * Failures bubble up as non-2xx so RevenueCat retries. SANDBOX events are ignored in production.
 */

import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  SubscriptionEnvironment,
  SubscriptionStatus,
} from '../../../../prisma/generated/prisma/enums';
import { getPremiumProduct } from '../subscription.products';
import { EntitlementService, EntitlementTx, PendingRefund } from './entitlement.service';
import { RevenueCatClient, RevenueCatPurchase, mapStore } from './revenuecat.client';
import { RevenueCatEvent, asString, asUserId, asUserIds } from './revenuecat-event';

export interface WebhookResult {
  status: 'processed' | 'duplicate' | 'ignored';
  reason?: string;
}

/** Thrown inside the event transaction to roll it back and answer 200 without recording the event. */
class SkipEvent extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

@Injectable()
export class RevenueCatWebhookService {
  private readonly logger = new Logger(RevenueCatWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlement: EntitlementService,
    private readonly revenueCat: RevenueCatClient
  ) {}

  async handle(payload: unknown): Promise<WebhookResult> {
    const event = this.parseEvent(payload);

    if (event.environment === 'SANDBOX' && !this.entitlement.isSandboxAllowed()) {
      this.logger.warn(
        `Ignoring SANDBOX RevenueCat event ${event.id} (${event.type}) in production`
      );
      return { status: 'ignored', reason: 'sandbox_in_production' };
    }

    switch (event.type) {
      case 'NON_RENEWING_PURCHASE':
        return this.onPurchase(event);
      case 'CANCELLATION':
        return this.onCancellation(event);
      case 'TRANSFER':
        return this.onTransfer(event);
      case 'TEST':
        this.logger.log(`RevenueCat TEST event ${event.id} received`);
        return { status: 'ignored', reason: 'test' };
      default:
        this.logger.log(`Ignoring RevenueCat event ${event.id} of type ${event.type}`);
        return { status: 'ignored', reason: 'unsupported_type' };
    }
  }

  // ---------------------------------------------------------------------------

  private async onPurchase(event: RevenueCatEvent): Promise<WebhookResult> {
    const product = getPremiumProduct(asString(event.product_id));
    const store = mapStore(event.store);
    const transactionId = asString(event.transaction_id);
    if (!product || !store || !transactionId) {
      this.logger.warn(
        `Ignoring purchase event ${event.id}: product=${String(event.product_id)} store=${String(event.store)} transaction=${String(transactionId)}`
      );
      return { status: 'ignored', reason: 'unknown_product_or_store' };
    }

    const userId = await this.resolveUserId(event);
    if (!userId) return { status: 'ignored', reason: 'unknown_user' };

    const currency = asString(event.currency);
    const amount =
      typeof event.price_in_purchased_currency === 'number' && currency?.length === 3
        ? event.price_in_purchased_currency
        : null;

    return this.runOnce(event, userId, async (tx) => {
      const outcome = await this.entitlement.grantPurchase(tx, userId, {
        transactionId,
        productId: product.productId,
        store,
        environment:
          event.environment === 'SANDBOX'
            ? SubscriptionEnvironment.SANDBOX
            : SubscriptionEnvironment.PRODUCTION,
        amount,
        currency,
      });
      return { status: outcome === 'granted' ? 'processed' : 'duplicate' };
    });
  }

  private async onCancellation(event: RevenueCatEvent): Promise<WebhookResult> {
    const transactionId = asString(event.transaction_id);
    const product = getPremiumProduct(asString(event.product_id));
    if (!product || !transactionId) {
      return { status: 'ignored', reason: 'unknown_product_or_transaction' };
    }

    // If the purchase has not arrived yet, the refund is recorded as pending so the purchase is
    // never granted when it shows up later: as a zero-day row when the user and store are known,
    // otherwise (anonymous / non-UUID / unknown app_user_id) as a marker keyed by transaction id.
    const store = mapStore(event.store);
    const userId = store ? await this.resolveUserId(event) : null;
    const appUserId = asUserId(event.app_user_id) ?? asString(event.app_user_id);
    const pending: PendingRefund =
      store && userId
        ? {
            userId,
            input: {
              transactionId,
              productId: product.productId,
              store,
              environment:
                event.environment === 'SANDBOX'
                  ? SubscriptionEnvironment.SANDBOX
                  : SubscriptionEnvironment.PRODUCTION,
            },
          }
        : { userId: null, appUserId };

    return this.runOnce(event, appUserId, async (tx) => {
      const outcome = await this.entitlement.refundPurchase(tx, transactionId, new Date(), pending);
      switch (outcome) {
        case 'refunded':
          return { status: 'processed' };
        case 'recorded_pending':
          return { status: 'processed', reason: 'pending_refund' };
        case 'duplicate':
          return { status: 'duplicate' };
        default:
          // Unreachable while a pending refund is always given; keep the event retryable.
          this.logger.warn(`Refund event ${event.id} for unknown transaction ${transactionId}`);
          throw new SkipEvent('unknown_transaction');
      }
    });
  }

  /**
   * TRANSFER: purchases moved between RevenueCat app user ids. We re-read the affected users
   * from RevenueCat (outside the DB transaction), then make our rows match: the receiving
   * users own the purchases, a sending user loses passes that left without a known new owner.
   */
  private async onTransfer(event: RevenueCatEvent): Promise<WebhookResult> {
    const fromIds = asUserIds(event.transferred_from);
    const toIds = asUserIds(event.transferred_to);
    if (fromIds.length === 0 && toIds.length === 0) {
      return { status: 'ignored', reason: 'no_known_users' };
    }
    if (!this.revenueCat.isConfigured()) {
      this.logger.warn(
        `TRANSFER event ${event.id} needs REVENUECAT_SECRET_API_KEY to reconcile; skipped`
      );
      return { status: 'ignored', reason: 'revenuecat_not_configured' };
    }

    const snapshots = new Map<string, RevenueCatPurchase[]>();
    for (const userId of new Set([...fromIds, ...toIds])) {
      snapshots.set(userId, await this.revenueCat.getPurchases(userId));
    }
    const ownedByReceivers = new Set(
      toIds.flatMap((id) => (snapshots.get(id) ?? []).map((p) => p.transactionId))
    );

    return this.runOnce(event, toIds[0] ?? fromIds[0] ?? null, async (tx) => {
      await this.lockTransferParties(tx, fromIds, toIds, snapshots);
      for (const userId of toIds) {
        const exists = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
        if (exists) {
          await this.entitlement.reconcilePurchases(tx, userId, snapshots.get(userId) ?? []);
        }
      }
      for (const userId of fromIds) {
        const keep = new Set((snapshots.get(userId) ?? []).map((p) => p.transactionId));
        const rows = await tx.subscription.findMany({
          where: { userId, status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.FROZEN] } },
        });
        for (const row of rows) {
          if (!keep.has(row.storeTransactionId) && !ownedByReceivers.has(row.storeTransactionId)) {
            await this.entitlement.revokeTransferred(tx, row);
          }
        }
      }
      return { status: 'processed' };
    });
  }

  /**
   * Takes every transfer lock, user locks first: senders, receivers and current owners of the
   * purchases in one sorted call, then the receivers' purchases (not the senders') in one
   * lock-id statement. A receiver we do not know is skipped later; its purchases may still be
   * locked here, which is harmless and rare.
   */
  private async lockTransferParties(
    tx: EntitlementTx,
    fromIds: string[],
    toIds: string[],
    snapshots: Map<string, RevenueCatPurchase[]>
  ): Promise<void> {
    const transactionIds = [...snapshots.values()].flatMap((purchases) =>
      purchases.map((p) => p.transactionId)
    );
    await this.entitlement.lockPurchaseOwners(tx, [...fromIds, ...toIds], transactionIds);
    await this.entitlement.lockUngrantedPurchases(
      tx,
      toIds.flatMap((id) => snapshots.get(id) ?? [])
    );
  }

  // ---------------------------------------------------------------------------

  /** Runs `work` in a transaction after claiming the event id; duplicate ids are skipped. */
  private async runOnce(
    event: RevenueCatEvent,
    appUserId: string | null,
    work: (tx: EntitlementTx) => Promise<WebhookResult>
  ): Promise<WebhookResult> {
    try {
      return await this.prisma.$transaction(async (tx): Promise<WebhookResult> => {
        const seen = await tx.paymentWebhookEvent.findUnique({
          where: { id: event.id },
          select: { id: true },
        });
        if (seen) return { status: 'duplicate' };
        await tx.paymentWebhookEvent.create({
          data: { id: event.id, type: event.type, appUserId },
        });
        return work(tx);
      });
    } catch (error) {
      if (error instanceof SkipEvent) {
        return { status: 'ignored', reason: error.reason };
      }
      // Concurrent delivery of the same event: the other transaction won. Only a violation of
      // the event-id key is a duplicate; any other unique violation (a refund marker or ledger row
      // racing another write) must fail so RevenueCat retries.
      if ((error as { code?: string }).code === 'P2002' && (await this.isEventRecorded(event.id))) {
        return { status: 'duplicate' };
      }
      throw error;
    }
  }

  /** True when another transaction has committed this event id (which is why our insert collided). */
  private async isEventRecorded(eventId: string): Promise<boolean> {
    const recorded = await this.prisma.paymentWebhookEvent.findUnique({
      where: { id: eventId },
      select: { id: true },
    });
    return !!recorded;
  }

  private async resolveUserId(event: RevenueCatEvent): Promise<string | null> {
    const appUserId = asUserId(event.app_user_id);
    if (!appUserId) {
      this.logger.warn(`RevenueCat event ${event.id}: app_user_id is not one of our user ids`);
      return null;
    }
    const user = await this.prisma.user.findUnique({
      where: { id: appUserId },
      select: { id: true },
    });
    if (!user) {
      this.logger.warn(`RevenueCat event ${event.id}: unknown user ${appUserId}`);
      return null;
    }
    return user.id;
  }

  private parseEvent(payload: unknown): RevenueCatEvent {
    const event = (payload as { event?: unknown } | null)?.event;
    if (!event || typeof event !== 'object') {
      throw new BadRequestException('Invalid RevenueCat payload');
    }
    const { id, type } = event as { id?: unknown; type?: unknown };
    if (typeof id !== 'string' || !id || typeof type !== 'string' || !type) {
      throw new BadRequestException('Invalid RevenueCat event');
    }
    return event as RevenueCatEvent;
  }
}
