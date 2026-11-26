/**
 * Global guard: answers 426 Upgrade Required to an app build below the minimum supported version.
 *
 * Health probes and webhooks are exempt, and so is any request without a usable version header.
 *
 * @module Common/AppVersion
 */

import { CanActivate, ExecutionContext, HttpException, Injectable, Logger } from '@nestjs/common';
import {
  APP_PLATFORM_HEADER,
  APP_UPDATE_MESSAGE,
  APP_UPDATE_REQUIRED,
  APP_VERSION_HEADER,
  AppVersionPolicy,
} from './app-version.policy';
import { parseVersion } from './app-version';

const UPGRADE_REQUIRED = 426;

/** Load balancer probes (`/health`, `/health/ready`) and provider callbacks answer whatever the client version is. */
const HEALTH_PREFIX = '/api/v1/health';
const WEBHOOKS_PREFIX = '/api/v1/webhooks';

interface RequestLike {
  url?: string;
  headers: Record<string, string | string[] | undefined>;
}

export function isExemptPath(url: string | undefined): boolean {
  const path = (url ?? '').split('?', 1)[0]?.toLowerCase() ?? '';
  return (
    path.startsWith(HEALTH_PREFIX) ||
    path === WEBHOOKS_PREFIX ||
    path.startsWith(`${WEBHOOKS_PREFIX}/`)
  );
}

@Injectable()
export class AppVersionGuard implements CanActivate {
  private readonly logger = new Logger(AppVersionGuard.name);

  constructor(private readonly policy: AppVersionPolicy) {}

  canActivate(context: ExecutionContext): boolean {
    if (!this.policy.enabled || context.getType() !== 'http') return true;
    const request = context.switchToHttp().getRequest<RequestLike>();
    if (isExemptPath(request.url)) return true;

    const version = request.headers[APP_VERSION_HEADER];
    if (version === undefined) return true;
    if (typeof version !== 'string' || !parseVersion(version)) {
      this.logger.debug('Ignoring an unparseable X-App-Version header');
      return true;
    }
    const platform = request.headers[APP_PLATFORM_HEADER];
    const verdict = this.policy.check(version, Array.isArray(platform) ? undefined : platform);
    if (!verdict.blocked) return true;

    throw new HttpException(
      {
        statusCode: UPGRADE_REQUIRED,
        error: 'Upgrade Required',
        code: APP_UPDATE_REQUIRED,
        message: APP_UPDATE_MESSAGE,
        minVersion: verdict.minVersion,
      },
      UPGRADE_REQUIRED
    );
  }
}
