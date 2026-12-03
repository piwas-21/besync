/**
 * The analytics event list and its runtime whitelist: which events exist, which properties each may
 * carry, and the sanitizer that drops everything else. Used by `analytics.ts` (see its privacy contract).
 */

/** The complete MVP event list and the (non-personal) properties each one may carry. */
export interface AnalyticsEvents {
  app_open: undefined;
  onboarding_completed: undefined;
  profile_photo_added: undefined;
  match_created: undefined;
  first_message_sent: undefined;
  report_submitted: undefined;
  block_submitted: undefined;
  premium_paywall_viewed: undefined;
  premium_purchase_succeeded: undefined;
  profile_paused: undefined;
  profile_resumed: undefined;
  verification_submitted: { method: 'phone' | 'selfie' };
}

export type AnalyticsEventName = keyof AnalyticsEvents;

/** Optional properties (`count?: number`) include undefined; the rule is chosen on the defined type. */
type RuleFor<V> = [V] extends [never]
  ? never
  : [V] extends [number]
    ? number extends V
      ? 'number'
      : readonly V[]
    : [V] extends [boolean]
      ? 'boolean'
      : readonly V[];

/**
 * Rule for one property: `'number'` / `'boolean'` for the plain types (numbers are range-checked),
 * otherwise the exact allow-list of the literal values (string or numeric literal unions).
 */
export type PropertyRule<V> = RuleFor<NonNullable<V>>;

/**
 * Rules for every property of every event. Events without properties (`undefined`) must map to
 * `{}`: any key there fails tsc. Every property of every event is a required key, so adding one
 * to `AnalyticsEvents` without a rule fails tsc as well.
 */
export type AnalyticsPropertyRules = {
  readonly [E in AnalyticsEventName]: AnalyticsEvents[E] extends undefined
    ? { readonly [key: string]: never }
    : { readonly [K in keyof AnalyticsEvents[E]]-?: PropertyRule<AnalyticsEvents[E][K]> };
};

/** Runtime whitelist: event -> property -> allowed values. Unlisted events, keys, values are dropped. */
export const ALLOWED_PROPERTIES = {
  app_open: {},
  onboarding_completed: {},
  profile_photo_added: {},
  match_created: {},
  first_message_sent: {},
  report_submitted: {},
  block_submitted: {},
  premium_paywall_viewed: {},
  premium_purchase_succeeded: {},
  profile_paused: {},
  profile_resumed: {},
  verification_submitted: { method: ['phone', 'selfie'] },
} as const satisfies AnalyticsPropertyRules;

/**
 * Numeric properties must stay below this magnitude: 5 digits can never be a phone number or an
 * id-like value, while counts and small scores fit. (Nothing numeric exists yet; the bound is the
 * guard for when one is added.)
 */
const MAX_NUMBER = 99_999;

type SafeValue = string | number | boolean;

function isAllowedValue(rule: unknown, value: unknown): value is SafeValue {
  if (Array.isArray(rule)) return rule.includes(value);
  if (rule === 'number') return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_NUMBER;
  if (rule === 'boolean') return typeof value === 'boolean';
  return false;
}

/**
 * Keep only whitelisted keys whose value the rule allows (exact enum member, small number,
 * boolean); undefined when nothing is left. Enum membership is stricter than any PII pattern, so
 * email-, phone- and date-shaped strings are rejected simply for not being listed.
 */
export function sanitizeProperties(event: AnalyticsEventName, properties: unknown): Record<string, SafeValue> | undefined {
  if (typeof properties !== 'object' || properties === null) return undefined;
  const rules: Record<string, unknown> = ALLOWED_PROPERTIES[event];
  const entries = Object.entries(properties).filter(
    (entry): entry is [string, SafeValue] =>
      Object.prototype.hasOwnProperty.call(rules, entry[0]) && isAllowedValue(rules[entry[0]], entry[1]),
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}
