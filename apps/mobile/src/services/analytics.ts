/**
 * Product analytics (PostHog, EU cloud by default).
 *
 * Privacy contract (GDPR, opt-in):
 * - Does nothing unless EXPO_PUBLIC_POSTHOG_KEY is set AND the user granted the "analytics"
 *   consent (stored server-side as a ConsentRecord). Every public function is a no-op otherwise;
 *   the SDK is not even constructed before consent.
 * - Revoking consent opts out, resets the SDK identity, shuts the client down and drops it
 *   synchronously: nothing is tracked or sent after `disableAnalytics()` returns.
 * - Identity = our user id only (no email, name or other traits). No session replay, no
 *   autocapture, no lifecycle events, no automatic screen tracking, no error capture.
 * - Only the events in `AnalyticsEvents` exist; properties are non-personal enums.
 */

import PostHog from 'posthog-react-native';
import gdprApi from '../api/gdpr';

const DEFAULT_HOST = 'https://eu.i.posthog.com';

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
  verification_submitted: { method: 'phone' | 'selfie' };
}

export type AnalyticsEventName = keyof AnalyticsEvents;

/**
 * Runtime whitelist: event name -> property keys it may carry. `satisfies` ties it to
 * `AnalyticsEvents`: a missing event or a key that is not in the event's property type fails tsc.
 */
const ALLOWED_PROPERTY_KEYS = {
  app_open: [],
  onboarding_completed: [],
  profile_photo_added: [],
  match_created: [],
  first_message_sent: [],
  report_submitted: [],
  block_submitted: [],
  premium_paywall_viewed: [],
  premium_purchase_succeeded: [],
  verification_submitted: ['method'],
} as const satisfies {
  [E in AnalyticsEventName]: ReadonlyArray<keyof NonNullable<AnalyticsEvents[E]>>;
};

/** Property values are short enums; anything longer is treated as free text and dropped. */
const MAX_VALUE_LENGTH = 32;
const EMAIL_SHAPED = /\S+@\S+/;
const PHONE_SHAPED = /\+?\d[\d\s().-]{5,}\d/;

type SafeValue = string | number | boolean;

function isSafeValue(value: unknown): value is SafeValue {
  if (typeof value === 'number' || typeof value === 'boolean') return true;
  if (typeof value !== 'string') return false;
  return value.length <= MAX_VALUE_LENGTH && !EMAIL_SHAPED.test(value) && !PHONE_SHAPED.test(value);
}

/** Keep only whitelisted keys with non-PII-looking values; undefined when nothing is left. */
function sanitizeProperties(event: AnalyticsEventName, properties: unknown): Record<string, SafeValue> | undefined {
  if (typeof properties !== 'object' || properties === null) return undefined;
  const allowed: readonly string[] = ALLOWED_PROPERTY_KEYS[event];
  const entries = Object.entries(properties).filter(
    (entry): entry is [string, SafeValue] => allowed.includes(entry[0]) && isSafeValue(entry[1]),
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

const key = (): string | undefined => {
  const value = process.env.EXPO_PUBLIC_POSTHOG_KEY?.trim();
  return value ? value : undefined;
};

const host = (): string => process.env.EXPO_PUBLIC_POSTHOG_HOST?.trim() || DEFAULT_HOST;

/** The SDK's persisted-property setter (public on the core class), used only to drop the queue. */
interface QueueStore {
  setPersistedProperty(key: 'queue', value: null): void;
}

let client: PostHog | null = null;
/** Incremented on every enable/disable so a slow async step can tell it has been superseded. */
let generation = 0;
let currentUserId: string | null = null;
let appOpenSent = false;

/** True when a project key is configured (the toggle / prompt are hidden otherwise). */
export function isAnalyticsAvailable(): boolean {
  return key() !== undefined;
}

function createClient(apiKey: string): PostHog {
  return new PostHog(apiKey, {
    host: host(),
    defaultOptIn: false, // nothing is sent until optIn() below
    disableGeoip: true,
    captureAppLifecycleEvents: false,
    enableSessionReplay: false,
    // Feature flags are off on purpose: with them on, reset() (revoke / logout) fires a POST
    // /flags with a fresh anonymous id and device properties, i.e. traffic AFTER withdrawal.
    disableRemoteFeatureFlags: true,
    preloadFeatureFlags: false,
    setDefaultPersonProperties: false,
    // Send each event right away so (almost) nothing waits in the persisted queue.
    flushAt: 1,
    errorTracking: { autocapture: false },
  });
}

/** Turn analytics off right now: opt out, forget the identity, stop and drop the client. */
export function disableAnalytics(): void {
  generation += 1;
  const current = client;
  client = null;
  if (!current) return;
  try {
    void current.optOut();
    // The SDK has no public "discard queue" call and shutdown() flushes whatever is queued, so
    // empty the persisted event queue first: nothing captured before the revoke is sent after it.
    (current as unknown as QueueStore).setPersistedProperty('queue', null);
    current.reset(); // flags are disabled above, so this makes no request
    void current.shutdown(0); // queue is empty: stops timers, flushes nothing
  } catch {
    // The client is already unreachable from here; nothing can be sent through it again.
  }
}

/** Apply the user's consent decision. `granted === false` (or no key) disables everything. */
export async function setAnalyticsConsent(granted: boolean, userId?: string): Promise<void> {
  if (userId) currentUserId = userId;
  const apiKey = key();
  if (!granted || !apiKey) {
    disableAnalytics();
    return;
  }
  if (client) return;

  const mine = ++generation;
  const created = createClient(apiKey);
  try {
    await created.optIn();
  } catch {
    // Could not persist the opt-in: stay disabled.
    void created.shutdown();
    return;
  }
  if (mine !== generation) {
    // Consent was withdrawn (or changed) while opting in.
    void created.optOut();
    void created.shutdown();
    return;
  }
  client = created;
  if (currentUserId) created.identify(currentUserId);
}

/** After logout: forget the user and stop everything (the next login re-reads the server state). */
export function resetAnalytics(): void {
  currentUserId = null;
  appOpenSent = false;
  disableAnalytics();
}

/**
 * After login / session restore: read the consent from the server and apply it. A failed read
 * leaves analytics off (never assume consent).
 */
export async function syncAnalyticsConsent(userId: string): Promise<void> {
  currentUserId = userId;
  if (!isAnalyticsAvailable()) return;
  const mine = generation;
  let granted = false;
  try {
    const state = await gdprApi.getConsent();
    granted = state.analytics?.granted === true;
  } catch {
    granted = false;
  }
  // Logged out / switched user / consent changed from the UI while the request was in flight.
  if (mine !== generation || currentUserId !== userId) return;
  await setAnalyticsConsent(granted, userId);
  if (granted && client && !appOpenSent) {
    appOpenSent = true;
    track('app_open');
  }
}

/** Send one of the whitelisted events. No-op while disabled. */
export function track<E extends AnalyticsEventName>(
  event: E,
  ...args: AnalyticsEvents[E] extends undefined ? [] : [properties: AnalyticsEvents[E]]
): void {
  const current = client;
  if (!current) return;
  if (!Object.prototype.hasOwnProperty.call(ALLOWED_PROPERTY_KEYS, event)) {
    // Not a whitelisted event (a cast got past the types): drop it. No event name, no properties.
    if (__DEV__) console.warn('[analytics] dropped an unknown event');
    return;
  }
  try {
    current.capture(event, sanitizeProperties(event, args[0]));
  } catch {
    // Analytics must never break the app.
  }
}
