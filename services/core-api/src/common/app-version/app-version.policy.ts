/**
 * Decides whether an app build is too old for this API.
 *
 * @module Common/AppVersion
 */

import { Injectable } from '@nestjs/common';
import { compareVersions, parseVersion } from './app-version';
import { AppVersionConfig, MinVersion } from './app-version.config';

/** Machine-readable code of a refusal, in the HTTP body and in the socket error data. */
export const APP_UPDATE_REQUIRED = 'APP_UPDATE_REQUIRED';
export const APP_UPDATE_MESSAGE = 'Please update BeSync to continue.';

/** Header names the app sends on every request (the socket handshake `auth` uses appVersion/appPlatform). */
export const APP_VERSION_HEADER = 'x-app-version';
export const APP_PLATFORM_HEADER = 'x-app-platform';

export type AppVersionVerdict =
  { readonly blocked: false } | { readonly blocked: true; readonly minVersion: string };

const ALLOWED: AppVersionVerdict = { blocked: false };

@Injectable()
export class AppVersionPolicy {
  constructor(private readonly config: AppVersionConfig) {}

  /** True when at least one minimum is configured. */
  get enabled(): boolean {
    return Boolean(this.config.default || this.config.ios || this.config.android);
  }

  /**
   * Blocked only when the version parses and is below the minimum of its platform. A missing or
   * unparseable version is always allowed (web, scripts; a malformed value never locks anyone out).
   */
  check(version: unknown, platform: unknown): AppVersionVerdict {
    if (!this.enabled) return ALLOWED;
    const parsed = parseVersion(version);
    if (!parsed) return ALLOWED;
    const min = this.minimumFor(platform);
    if (!min || compareVersions(parsed, min.parsed) >= 0) return ALLOWED;
    return { blocked: true, minVersion: min.text };
  }

  private minimumFor(platform: unknown): MinVersion | undefined {
    const name = typeof platform === 'string' ? platform.trim().toLowerCase() : '';
    if (name === 'ios') return this.config.ios ?? this.config.default;
    if (name === 'android') return this.config.android ?? this.config.default;
    return this.config.default;
  }
}
