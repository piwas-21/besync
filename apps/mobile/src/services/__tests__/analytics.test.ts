const mockInstances: MockPostHog[] = [];
let mockOptInImpl: () => Promise<void> = async () => undefined;

class MockPostHog {
  optIn = jest.fn(() => mockOptInImpl());
  optOut = jest.fn(async () => undefined);
  reset = jest.fn();
  shutdown = jest.fn(async () => undefined);
  identify = jest.fn();
  capture = jest.fn();
  setPersistedProperty = jest.fn();
  // Anything network-ish that must never be touched on the revoke path
  flush = jest.fn(async () => undefined);
  reloadFeatureFlags = jest.fn();
  reloadFeatureFlagsAsync = jest.fn();
  constructor(
    public apiKey: string,
    public options: Record<string, unknown>,
  ) {
    mockInstances.push(this);
  }
}

jest.mock('posthog-react-native', () => ({ __esModule: true, default: MockPostHog }));
const mockGetConsent = jest.fn();
jest.mock('../../api/gdpr', () => ({ __esModule: true, default: { getConsent: () => mockGetConsent() } }));


import type { AnalyticsPropertyRules, PropertyRule } from '../analytics';

type Analytics = typeof import('../analytics');
let a: Analytics;

beforeEach(() => {
  jest.resetModules();
  mockInstances.length = 0;
  mockOptInImpl = async () => undefined;
  mockGetConsent.mockReset();
  process.env.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
  a = require('../analytics');
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
});

describe('analytics without key or consent', () => {
  it('no key: unavailable and nothing is constructed even if consent is granted', async () => {
    delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
    expect(a.isAnalyticsAvailable()).toBe(false);
    await a.setAnalyticsConsent(true, 'u1');
    a.track('app_open');
    expect(mockInstances).toHaveLength(0);
  });

  it('blank key counts as no key', () => {
    process.env.EXPO_PUBLIC_POSTHOG_KEY = '   ';
    expect(a.isAnalyticsAvailable()).toBe(false);
  });

  it('no consent: SDK is never constructed and track is a no-op', async () => {
    await a.setAnalyticsConsent(false, 'u1');
    a.track('app_open');
    expect(mockInstances).toHaveLength(0);
  });

  it('track before any consent does nothing', () => {
    a.track('match_created');
    expect(mockInstances).toHaveLength(0);
  });

  it('syncAnalyticsConsent leaves analytics off when the consent read fails', async () => {
    mockGetConsent.mockRejectedValue(new Error('offline'));
    await a.syncAnalyticsConsent('u1');
    expect(mockInstances).toHaveLength(0);
  });

  it('syncAnalyticsConsent skips the consent request without a key', async () => {
    delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
    await a.syncAnalyticsConsent('u1');
    expect(mockGetConsent).not.toHaveBeenCalled();
  });
});

describe('analytics with consent', () => {
  it('creates a locked-down client, opts in, identifies by user id only', async () => {
    await a.setAnalyticsConsent(true, 'u1');
    expect(mockInstances).toHaveLength(1);
    const c = mockInstances[0];
    expect(c.options).toMatchObject({
      defaultOptIn: false,
      captureAppLifecycleEvents: false,
      enableSessionReplay: false,
      disableRemoteFeatureFlags: true,
      disableGeoip: true,
      setDefaultPersonProperties: false,
    });
    expect(c.optIn).toHaveBeenCalled();
    expect(c.identify).toHaveBeenCalledWith('u1');
  });

  it('track captures once enabled', async () => {
    await a.setAnalyticsConsent(true, 'u1');
    a.track('verification_submitted', { method: 'phone' });
    expect(mockInstances[0].capture).toHaveBeenCalledWith('verification_submitted', { method: 'phone' });
  });

  it('sends no personal data: identify gets the user id alone, capture only the whitelisted properties', async () => {
    await a.setAnalyticsConsent(true, 'u1');
    a.track('app_open');
    a.track('verification_submitted', { method: 'selfie' });
    const c = mockInstances[0];
    expect(c.identify.mock.calls).toEqual([['u1']]);
    expect(c.capture.mock.calls).toEqual([
      ['app_open', undefined],
      ['verification_submitted', { method: 'selfie' }],
    ]);
    const serialized = JSON.stringify([c.identify.mock.calls, c.capture.mock.calls]);
    expect(serialized).not.toMatch(/@|email|name|phone number/i);
  });

  it('the PII regex used above can fail: it matches PII-bearing payloads', () => {
    const pii = [
      JSON.stringify([['u1'], [['verification_submitted', { method: 'phone', email: 'a@b.com' }]]]),
      JSON.stringify([['u1'], [['verification_submitted', { name: 'Jane' }]]]),
    ];
    for (const payload of pii) expect(payload).toMatch(/@|email|name|phone number/i);
  });

  it('does not create a second client when already enabled', async () => {
    await a.setAnalyticsConsent(true, 'u1');
    await a.setAnalyticsConsent(true, 'u1');
    expect(mockInstances).toHaveLength(1);
  });

  it('sync sends app_open once when the server says granted', async () => {
    mockGetConsent.mockResolvedValue({ analytics: { granted: true } });
    await a.syncAnalyticsConsent('u1');
    await a.syncAnalyticsConsent('u1');
    const events = mockInstances[0].capture.mock.calls.filter((c) => c[0] === 'app_open');
    expect(events).toHaveLength(1);
  });

  it('stays disabled (and shuts the client down) if opt-in fails', async () => {
    mockOptInImpl = async () => {
      throw new Error('storage');
    };
    await a.setAnalyticsConsent(true, 'u1');
    a.track('app_open');
    expect(mockInstances[0].capture).not.toHaveBeenCalled();
    expect(mockInstances[0].shutdown).toHaveBeenCalled();
    expect(mockInstances[0].identify).not.toHaveBeenCalled();
  });
});

describe('runtime whitelist', () => {
  const track = (event: string, props?: unknown) =>
    (a.track as unknown as (e: string, p?: unknown) => void)(event, props);

  beforeEach(async () => {
    await a.setAnalyticsConsent(true, 'u1');
  });

  it('drops an extra email property passed through a cast', () => {
    track('verification_submitted', { method: 'phone', email: 'jane@example.com' });
    const c = mockInstances[0];
    expect(c.capture.mock.calls).toEqual([['verification_submitted', { method: 'phone' }]]);
    expect(JSON.stringify(c.capture.mock.calls)).not.toContain('jane@example.com');
  });

  it('drops an unknown event', () => {
    track('profile_viewed', { id: 'x' });
    expect(mockInstances[0].capture).not.toHaveBeenCalled();
  });

  it('drops unknown property keys, also on events that take none', () => {
    track('match_created', { userId: 'u2' });
    track('verification_submitted', { method: 'selfie', extra: 'x' });
    expect(mockInstances[0].capture.mock.calls).toEqual([
      ['match_created', undefined],
      ['verification_submitted', { method: 'selfie' }],
    ]);
  });

  it.each([
    ['email-shaped', 'jane@example.com'],
    ['phone-shaped', '+49 170 1234567'],
    ['digits-only phone', '01701234567'],
    ['too long', 'x'.repeat(33)],
  ])('drops a %s value under an allowed key', (_label, value) => {
    track('verification_submitted', { method: value });
    expect(mockInstances[0].capture.mock.calls).toEqual([['verification_submitted', undefined]]);
  });

  it('drops a phone-sized number and a boolean under an enum key', () => {
    track('verification_submitted', { method: 4917012345678 });
    track('verification_submitted', { method: true });
    expect(mockInstances[0].capture.mock.calls).toEqual([
      ['verification_submitted', undefined],
      ['verification_submitted', undefined],
    ]);
  });

  it('drops a string outside the enum, keeps every listed value', () => {
    track('verification_submitted', { method: 'email' });
    track('verification_submitted', { method: 'phone' });
    track('verification_submitted', { method: 'selfie' });
    expect(mockInstances[0].capture.mock.calls).toEqual([
      ['verification_submitted', undefined],
      ['verification_submitted', { method: 'phone' }],
      ['verification_submitted', { method: 'selfie' }],
    ]);
  });

  it('property rules: events without properties accept no key (type level)', () => {
    const rules = {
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
    // @ts-expect-error a property-less event cannot list keys
    const badKey = { ...rules, app_open: { email: ['x'] } } as const satisfies AnalyticsPropertyRules;
    // @ts-expect-error every property of an event needs a rule
    const missing = { ...rules, verification_submitted: {} } as const satisfies AnalyticsPropertyRules;
    // @ts-expect-error values must come from the property's literal union
    const badValue = { ...rules, verification_submitted: { method: ['email'] } } as const satisfies AnalyticsPropertyRules;
    expect([badKey, missing, badValue]).toHaveLength(3);
  });

  it('property rules: optional number/boolean keep their kind, numeric literal unions are exact lists (type level)', () => {
    const optionalNumber: PropertyRule<number | undefined> = 'number';
    const optionalBoolean: PropertyRule<boolean | undefined> = 'boolean';
    const exactList: PropertyRule<1 | 2> = [1, 2];
    const optionalList: PropertyRule<'a' | 'b' | undefined> = ['a', 'b'];
    // @ts-expect-error an optional number is not a list rule
    const numberAsList: PropertyRule<number | undefined> = [1];
    // @ts-expect-error a numeric literal union is not the range rule
    const unionAsRange: PropertyRule<1 | 2> = 'number';
    // @ts-expect-error values outside the numeric union are rejected
    const badMember: PropertyRule<1 | 2> = [3];
    expect([optionalNumber, optionalBoolean, exactList, optionalList, numberAsList, unionAsRange, badMember]).toHaveLength(7);
  });

  it('drops non-primitive values', () => {
    track('verification_submitted', { method: { nested: 'phone' } });
    expect(mockInstances[0].capture.mock.calls).toEqual([['verification_submitted', undefined]]);
  });
});

describe('revoking consent', () => {
  it('opts out, clears queue, resets, shuts down; never flushes, reloads flags or captures', async () => {
    await a.setAnalyticsConsent(true, 'u1');
    const c = mockInstances[0];
    c.capture.mockClear();

    await a.setAnalyticsConsent(false);

    expect(c.optOut).toHaveBeenCalledTimes(1);
    expect(c.setPersistedProperty).toHaveBeenCalledWith('queue', null);
    expect(c.reset).toHaveBeenCalledTimes(1);
    expect(c.shutdown).toHaveBeenCalledTimes(1);
    expect(c.shutdown).toHaveBeenCalledWith(0); // 0 ms: nothing to wait for or flush
    expect(c.capture).not.toHaveBeenCalled();
    // queue must be emptied BEFORE shutdown (shutdown flushes whatever is queued)
    expect(c.setPersistedProperty.mock.invocationCallOrder[0]).toBeLessThan(c.shutdown.mock.invocationCallOrder[0]);
    expect(c.flush).not.toHaveBeenCalled();
    expect(c.reloadFeatureFlags).not.toHaveBeenCalled();
    expect(c.reloadFeatureFlagsAsync).not.toHaveBeenCalled();
  });

  it('track is a no-op immediately after revoke', async () => {
    await a.setAnalyticsConsent(true, 'u1');
    const c = mockInstances[0];
    c.capture.mockClear();
    a.disableAnalytics();
    a.track('app_open');
    expect(c.capture).not.toHaveBeenCalled();
  });

  it('disable is idempotent and does not touch the old client twice', async () => {
    await a.setAnalyticsConsent(true, 'u1');
    a.disableAnalytics();
    a.disableAnalytics();
    expect(mockInstances[0].optOut).toHaveBeenCalledTimes(1);
  });

  it('resetAnalytics (logout) disables and forgets the user', async () => {
    await a.setAnalyticsConsent(true, 'u1');
    a.resetAnalytics();
    expect(mockInstances[0].optOut).toHaveBeenCalled();
    await a.setAnalyticsConsent(true); // no user id remembered
    expect(mockInstances[1].identify).not.toHaveBeenCalled();
  });

  it('revoke during a slow opt-in discards the new client (never active)', async () => {
    let finishOptIn!: () => void;
    mockOptInImpl = () => new Promise<void>((r) => (finishOptIn = r));
    const pending = a.setAnalyticsConsent(true, 'u1');
    const c = mockInstances[0];
    a.disableAnalytics(); // revoke while opt-in is in flight
    finishOptIn();
    await pending;
    a.track('app_open');
    expect(c.capture).not.toHaveBeenCalled();
    expect(c.identify).not.toHaveBeenCalled();
    expect(c.optOut).toHaveBeenCalled();
    expect(c.shutdown).toHaveBeenCalled();
  });
});
