/**
 * JWT Strategy for Passport
 *
 * Validates JWT tokens: signature/expiry (passport-jwt), jti blacklist (Redis, logout) and
 * the tokenVersion claim against the database (revocation that survives a Redis outage).
 *
 * @module Identity/Strategies
 */

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { TokenBlacklistService } from '../../../common/redis/token-blacklist.service';
import { isPremiumNow } from '../../subscription/subscription.utils';

interface JwtPayload {
  sub: string;
  jti?: string; // JWT ID for blacklist tracking
  tv?: number; // tokenVersion at issue time
  sid?: string; // session (refresh-token family) id
  iat?: number;
  exp?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly tokenBlacklist: TokenBlacklistService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload) {
    // Check if token is blacklisted (logged out). If Redis is down this logs an error and
    // answers false; the tokenVersion check below is what still enforces revocation.
    if (payload.jti) {
      const isBlacklisted = await this.tokenBlacklist.isBlacklisted(payload.jti);
      if (isBlacklisted) {
        throw new UnauthorizedException('Token has been revoked');
      }
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user || user.accountStatus !== 'ACTIVE') {
      throw new UnauthorizedException('User not found or inactive');
    }

    // Tokens issued before tokenVersion existed (no `tv`) or before the last "log out
    // everywhere" / password reset are no longer valid.
    if (typeof payload.tv !== 'number' || payload.tv !== user.tokenVersion) {
      throw new UnauthorizedException('Session has been revoked');
    }

    // Premium = paid tier with an unexpired subscription. Computed from the user we already
    // loaded (no extra query); sync-signal and discovery read it from req.user.isPremium.
    const isPremium = isPremiumNow(user.subscriptionTier, user.subscriptionExpires);

    return {
      id: user.id,
      sub: user.id,
      email: user.email,
      jti: payload.jti,
      sid: payload.sid,
      isPremium,
    };
  }
}
