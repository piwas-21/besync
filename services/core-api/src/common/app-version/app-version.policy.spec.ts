/**
 * Policy: below / equal / above the minimum, per-platform overrides, missing and malformed input.
 */

import { resolveAppVersionConfig } from './app-version.config';
import { AppVersionPolicy } from './app-version.policy';

const policyFor = (values: Record<string, string>) =>
  new AppVersionPolicy(
    resolveAppVersionConfig({ NODE_ENV: 'test', ...values } as NodeJS.ProcessEnv)
  );

describe('AppVersionPolicy', () => {
  const policy = policyFor({ MIN_SUPPORTED_APP_VERSION: '1.4.0' });

  it('blocks a version below the minimum and reports the minimum', () => {
    expect(policy.check('1.3.9', 'ios')).toEqual({ blocked: true, minVersion: '1.4.0' });
    expect(policy.check('0.9.0', 'android')).toEqual({ blocked: true, minVersion: '1.4.0' });
  });

  it('allows the minimum itself and anything above it (1.10.0 is above 1.9.9)', () => {
    expect(policy.check('1.4.0', 'ios')).toEqual({ blocked: false });
    expect(policy.check('1.4.1', 'ios')).toEqual({ blocked: false });
    expect(policyFor({ MIN_SUPPORTED_APP_VERSION: '1.9.9' }).check('1.10.0', 'ios')).toEqual({
      blocked: false,
    });
  });

  it('ignores the pre-release tag of the app version', () => {
    expect(policy.check('1.4.0-beta.2', 'ios')).toEqual({ blocked: false });
    expect(policy.check('1.3.9-rc.1', 'ios')).toEqual({ blocked: true, minVersion: '1.4.0' });
  });

  it('uses the default minimum for web, unknown and missing platforms', () => {
    expect(policy.check('1.0.0', 'web').blocked).toBe(true);
    expect(policy.check('1.0.0', 'symbian').blocked).toBe(true);
    expect(policy.check('1.0.0', undefined).blocked).toBe(true);
  });

  it('matches the platform case-insensitively', () => {
    const p = policyFor({ MIN_SUPPORTED_APP_VERSION_IOS: '2.0.0' });
    expect(p.check('1.0.0', 'IOS').blocked).toBe(true);
  });

  describe('per-platform overrides', () => {
    const p = policyFor({
      MIN_SUPPORTED_APP_VERSION: '1.4.0',
      MIN_SUPPORTED_APP_VERSION_IOS: '1.6.0',
      MIN_SUPPORTED_APP_VERSION_ANDROID: '1.2.0',
    });

    it('an override replaces the default for its platform only', () => {
      expect(p.check('1.5.0', 'ios')).toEqual({ blocked: true, minVersion: '1.6.0' });
      expect(p.check('1.5.0', 'android')).toEqual({ blocked: false });
      expect(p.check('1.1.0', 'android')).toEqual({ blocked: true, minVersion: '1.2.0' });
      expect(p.check('1.3.0', 'web')).toEqual({ blocked: true, minVersion: '1.4.0' });
    });

    it('an override works without a default (the other platforms are not enforced)', () => {
      const iosOnly = policyFor({ MIN_SUPPORTED_APP_VERSION_IOS: '2.0.0' });
      expect(iosOnly.enabled).toBe(true);
      expect(iosOnly.check('1.0.0', 'ios').blocked).toBe(true);
      expect(iosOnly.check('1.0.0', 'android').blocked).toBe(false);
      expect(iosOnly.check('1.0.0', 'web').blocked).toBe(false);
    });
  });

  it.each([undefined, null, '', 'garbage', '1.2.3.4', ['1.0.0'], 7])(
    'allows a missing or unparseable version (%j)',
    (version) => {
      expect(policy.check(version, 'ios')).toEqual({ blocked: false });
    }
  );

  it('does not enforce anything when no minimum is set', () => {
    const off = policyFor({});
    expect(off.enabled).toBe(false);
    expect(off.check('0.0.1', 'ios')).toEqual({ blocked: false });
  });
});
