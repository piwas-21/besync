/**
 * RevenueCat Webhook Guard
 *
 * RevenueCat authenticates webhooks with a shared secret that it sends verbatim in the
 * Authorization header (no HMAC). The value is configured in the RevenueCat dashboard and in
 * REVENUECAT_WEBHOOK_AUTH. The comparison is constant time; a missing or wrong header, or an
 * unset secret, is a 401 (fail closed).
 */

import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

@Injectable()
export class RevenueCatWebhookGuard implements CanActivate {
  private readonly logger = new Logger(RevenueCatWebhookGuard.name);

  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('REVENUECAT_WEBHOOK_AUTH');
    if (!expected) {
      this.logger.error('REVENUECAT_WEBHOOK_AUTH is not set; rejecting webhook');
      throw new UnauthorizedException('Unauthorized');
    }

    const header = context.switchToHttp().getRequest().headers?.authorization;
    if (typeof header !== 'string' || header.length === 0) {
      throw new UnauthorizedException('Unauthorized');
    }

    // Hash both sides so timingSafeEqual gets equal-length buffers (and length is not leaked).
    if (!timingSafeEqual(digest(header), digest(expected))) {
      throw new UnauthorizedException('Unauthorized');
    }
    return true;
  }
}
