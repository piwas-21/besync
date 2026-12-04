import { BadRequestException } from '@nestjs/common';

/** Reading the fields of a RevenueCat webhook event: strings and our (canonical) user ids. */

export type RevenueCatEvent = Record<string, unknown> & { id: string; type: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * RevenueCat customer ids: the mobile app logs in to RevenueCat with the server's lowercase user
 * id (`loginPurchases` in apps/mobile/src/services/purchases.ts) and /sync looks up that same
 * lowercase id (subscription.service.ts). So a RevenueCat customer for one of our users always has
 * the lowercase id, and fetching purchases by the canonical id below reads the right customer.
 *
 * One of our user ids, in its canonical form: lowercase, like the text PostgreSQL returns for a
 * uuid. The match is case-insensitive (a uuid column compares case-insensitively, so an uppercase
 * id names the same user), but the lock ordering and the held-lock set compare plain strings, so
 * every id is canonicalised where it enters. Null when the value is not a uuid.
 */
export function asUserId(value: unknown): string | null {
  return typeof value === 'string' && UUID_RE.test(value) ? value.toLowerCase() : null;
}

export function asUserIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = value.flatMap((v) => asUserId(v) ?? []);
  return [...new Set(ids)];
}

/** The `event` of a RevenueCat webhook payload, once it has the id and type every event needs. */
export function parseRevenueCatEvent(payload: unknown): RevenueCatEvent {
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
