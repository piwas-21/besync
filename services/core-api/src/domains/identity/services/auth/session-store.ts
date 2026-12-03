/**
 * Session token storage: access JWT signing, refresh-token rows and the user-row lock.
 * Plain collaborator of AuthService (not a Nest provider), built from the same dependencies.
 *
 * @module Identity/Auth
 */

import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import {
  DEFAULT_ACCESS_TTL,
  DEFAULT_REFRESH_TTL,
  DEFAULT_REFRESH_MAX_TTL,
  resolveLostResponseWindowSeconds,
  parseDurationSeconds,
} from '../../config/jwt-config';
import { IssuableUser, SessionTokens, hashToken } from './auth.shared';

export class SessionStore {
  readonly accessTtlSeconds: number;
  readonly refreshTtlSeconds: number;
  readonly refreshMaxSeconds: number;
  /** How long after its rotation a replaced refresh token may still be retried (lost response). */
  readonly lostResponseWindowMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    config: ConfigService,
    private readonly logger: Logger
  ) {
    this.accessTtlSeconds = parseDurationSeconds(
      config.get<string>('JWT_ACCESS_TTL', DEFAULT_ACCESS_TTL)
    );
    this.refreshTtlSeconds = parseDurationSeconds(
      config.get<string>('JWT_REFRESH_TTL', DEFAULT_REFRESH_TTL)
    );
    this.refreshMaxSeconds = Math.max(
      this.refreshTtlSeconds,
      parseDurationSeconds(config.get<string>('JWT_REFRESH_MAX_TTL', DEFAULT_REFRESH_MAX_TTL))
    );
    // Bounded: at most 7 days and never above JWT_REFRESH_TTL (throws at boot otherwise)
    this.lostResponseWindowMs =
      resolveLostResponseWindowSeconds(
        config.get<string>('JWT_LOST_RESPONSE_WINDOW'),
        this.refreshTtlSeconds
      ) * 1000;
  }

  /** New session: fresh family id, access token + refresh token. */
  async issueSession(user: IssuableUser): Promise<SessionTokens> {
    const familyId = crypto.randomUUID();
    const now = new Date();
    // The family (the whole session chain) ends at an absolute time, however often it rotates.
    const familyExpiresAt = new Date(now.getTime() + this.refreshMaxSeconds * 1000);
    const refreshToken = await this.storeRefreshToken(
      user.id,
      familyId,
      crypto.randomUUID(),
      familyExpiresAt,
      now
    );
    await this.deleteExpiredRefreshTokens(user.id, now);
    return {
      token: this.generateAccessToken(user, familyId),
      refreshToken,
      expiresIn: this.accessTtlSeconds,
    };
  }

  /** Store the hash of a new random refresh token and return the raw value. */
  async storeRefreshToken(
    userId: string,
    familyId: string,
    id: string,
    familyExpiresAt: Date,
    now: Date,
    db: Pick<PrismaService, 'refreshToken'> = this.prisma
  ): Promise<string> {
    const raw = crypto.randomBytes(32).toString('base64url');
    // Never outlives its family
    const expiresAt = new Date(
      Math.min(now.getTime() + this.refreshTtlSeconds * 1000, familyExpiresAt.getTime())
    );
    await db.refreshToken.create({
      data: {
        id,
        userId,
        familyId,
        familyExpiresAt,
        tokenHash: hashToken(raw),
        expiresAt,
      },
    });
    return raw;
  }

  async revokeFamily(familyId: string, at: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: at },
    });
  }

  /** Housekeeping: expired rows can never be used again. Never fails the request. */
  async deleteExpiredRefreshTokens(userId: string, now: Date): Promise<void> {
    try {
      await this.prisma.refreshToken.deleteMany({
        where: { userId, expiresAt: { lt: now } },
      });
    } catch (error) {
      this.logger.warn('Failed to clean up expired refresh tokens', error);
    }
  }

  /**
   * Access JWT with a unique jti (blacklist), the user's tokenVersion (`tv`), the session id
   * (`sid`, used by logout / socket close) and the refresh-token family id (`fid`, checked against
   * the revoked-family set after a reuse detection). Both carry the family id.
   */
  generateAccessToken(user: IssuableUser, sessionId: string): string {
    const jti = crypto.randomUUID();
    return this.jwtService.sign({
      sub: user.id,
      jti,
      tv: user.tokenVersion ?? 0,
      sid: sessionId,
      fid: sessionId,
    });
  }

  /** `SELECT ... FOR UPDATE` on the user row; serialises session changes per user. */
  async lockUserRow(
    tx: { $queryRaw: PrismaService['$queryRaw'] },
    userId: string
  ): Promise<{ token_version: number; account_status: string } | undefined> {
    const rows = await tx.$queryRaw<Array<{ token_version: number; account_status: string }>>`
      SELECT "token_version", "account_status"::text AS "account_status"
      FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE`;
    return rows[0];
  }
}
