/**
 * Refresh-token rotation: exchange, lost-response retry and reuse detection.
 * Plain collaborator of AuthService (not a Nest provider), built from the same dependencies.
 *
 * @module Identity/Auth
 */

import { Logger, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { TokenBlacklistService } from '../../../../common/redis/token-blacklist.service';
import { SessionEventsService } from '../session-events.service';
import type { Prisma } from '../../../../../prisma/generated/prisma/client';
import { SessionStore } from './session-store';
import {
  ExistingRefreshToken,
  IssuableUser,
  IssuedRefreshToken,
  SessionTokens,
  hashToken,
} from './auth.shared';

export class RefreshRotation {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: SessionStore,
    private readonly tokenBlacklist: TokenBlacklistService,
    private readonly sessionEvents: SessionEventsService,
    private readonly logger: Logger
  ) {}

  /**
   * Exchange a refresh token for a new access token + a new refresh token.
   *
   * Reuse detection keeps ONE chain alive. The presented token is revoked (rotation) and
   * replaced by a successor. Presenting a token that is already replaced or revoked revokes the
   * whole family (theft signal), with exactly one exception, the LOST-RESPONSE RETRY: the server
   * committed the rotation but the client never stored the answer (signal loss, timeout, app
   * killed) and presents the same token again. That is accepted only when
   *   - the presented token was replaced by a normal rotation (it has a successor),
   *   - that rotation happened within JWT_LOST_RESPONSE_WINDOW (default 24 h), and
   *   - the successor was never used: it is not revoked and has no successor of its own.
   * Then the unused successor is KILLED (revoked, no successor) and a fresh token is issued from
   * the presented token's position, which now points at it. Each retry therefore kills the
   * previous unused successor, so exactly one live token ever exists, and a retry whose own
   * answer is lost can be retried again (the window stays anchored to the ORIGINAL rotation).
   *
   * Why this is safe:
   *   - "Successor unused" is what keeps a single live chain. The moment anybody uses the
   *     successor (a normal refresh), the presented token is no longer retryable: reuse, family
   *     revoked.
   *   - A thief replaying the token inside the window kills the real user's unused successor and
   *     takes the chain, but it is detected on the real user's next refresh: they present the
   *     killed token (revoked, no successor, outside the rule) and the whole family is revoked.
   *   - The window only bounds how long an IDLE device (suspended or killed app that never saw the
   *     answer) can still recover; it is not what makes the rule safe.
   * All of it runs inside the user-row-locked transaction, so it cannot interleave with a
   * rotation, logout or revokeAllSessions. A family also ends at its absolute lifetime
   * (JWT_REFRESH_MAX_TTL). The mobile client additionally refreshes single-flight
   * (apps/mobile/src/api/tokenRefresh.ts).
   */
  async refreshSession(rawRefreshToken: string): Promise<SessionTokens> {
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawRefreshToken) },
    });
    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const now = new Date();

    const replaced = !!existing.revokedAt;
    if (!replaced && (existing.expiresAt <= now || existing.familyExpiresAt <= now)) {
      throw new UnauthorizedException('Refresh token has expired');
    }
    if (replaced) {
      const withinWindow =
        !!existing.replacedById &&
        now.getTime() - existing.revokedAt!.getTime() <= this.store.lostResponseWindowMs &&
        existing.familyExpiresAt > now;
      // Anything else (revoked by logout / reuse detection, too old, family over): strict
      if (!withinWindow) {
        return this.rejectReusedToken(existing.familyId, existing.userId, now);
      }
    }

    const user = await this.prisma.user.findUnique({ where: { id: existing.userId } });
    if (!user || user.accountStatus !== 'ACTIVE') {
      await this.store.revokeFamily(existing.familyId, now);
      throw new UnauthorizedException('User not found or inactive');
    }

    const issued = replaced
      ? await this.retryAfterLostResponse(existing, user, now)
      : await this.rotate(existing, user, now);
    if (issued === null) {
      // Lost the claim (concurrent use of the same token), the successor was already used or
      // killed, or the token was revoked meanwhile (logout, logout-all, ...): reuse handling.
      // If the family is already revoked this is a harmless 401 without side effects.
      return this.rejectReusedToken(existing.familyId, existing.userId, now);
    }

    await this.store.deleteExpiredRefreshTokens(user.id, now);

    return {
      // tokenVersion as read under the user-row lock
      token: this.store.generateAccessToken(
        { id: user.id, tokenVersion: issued.tokenVersion },
        existing.familyId
      ),
      refreshToken: issued.raw,
      expiresIn: this.store.accessTtlSeconds,
    };
  }

  /**
   * Lost-response retry (see refreshSession): inside the user-row lock, re-validate everything,
   * kill the unused successor and issue a fresh token from the presented token's position.
   * Returns the new raw token (with the tokenVersion read under the lock), or null when the
   * retry is not allowed.
   */
  private async retryAfterLostResponse(
    existing: ExistingRefreshToken,
    user: IssuableUser,
    now: Date
  ): Promise<IssuedRefreshToken | null> {
    return this.prisma.$transaction(async (tx) => {
      const tokenVersion = await this.lockAndCheckUser(tx, existing.userId, user);
      const raw = await this.retryWithinLock(tx, existing, now);
      return raw === null ? null : { raw, tokenVersion };
    });
  }

  /**
   * Under the user-row lock: the user must still be ACTIVE and its tokenVersion unchanged since
   * the caller read it. A mismatch is NOT reuse: it means the session set changed under us
   * (logout-all, password reset, deletion), so answer a plain 401 and revoke nothing (those
   * operations already revoked what they meant to). Returns the tokenVersion read under the lock,
   * which the new access token must carry.
   */
  private async lockAndCheckUser(
    tx: Prisma.TransactionClient,
    userId: string,
    snapshot: IssuableUser
  ): Promise<number> {
    const current = await this.store.lockUserRow(tx, userId);
    if (
      !current ||
      current.account_status !== 'ACTIVE' ||
      current.token_version !== (snapshot.tokenVersion ?? 0)
    ) {
      throw new UnauthorizedException('Session is no longer valid');
    }
    return current.token_version;
  }

  /**
   * The retry itself. The caller MUST hold the user-row lock (inside a transaction). Re-reads the
   * presented token and its successor, so nothing can have changed since the caller looked.
   */
  private async retryWithinLock(
    tx: Prisma.TransactionClient,
    existing: ExistingRefreshToken,
    now: Date
  ): Promise<string | null> {
    const presented = await tx.refreshToken.findUnique({ where: { id: existing.id } });
    if (
      !presented?.revokedAt ||
      !presented.replacedById ||
      now.getTime() - presented.revokedAt.getTime() > this.store.lostResponseWindowMs ||
      presented.familyExpiresAt <= now
    ) {
      return null;
    }
    const successor = await tx.refreshToken.findUnique({ where: { id: presented.replacedById } });
    if (
      !successor ||
      successor.revokedAt || // already used, killed by an earlier retry, or revoked on purpose
      successor.replacedById || // already rotated: the chain moved on
      successor.expiresAt <= now ||
      successor.familyExpiresAt <= now
    ) {
      return null;
    }

    // Kill the unused successor (revoked WITHOUT a successor, so presenting it later is reuse)
    const killed = await tx.refreshToken.updateMany({
      where: { id: successor.id, revokedAt: null, replacedById: null },
      data: { revokedAt: now },
    });
    if (killed.count !== 1) return null;

    const newId = crypto.randomUUID();
    const raw = await this.store.storeRefreshToken(
      existing.userId,
      existing.familyId,
      newId,
      existing.familyExpiresAt,
      now,
      tx
    );

    // The presented token now points at the new successor, so if THIS answer is lost as well
    // the client can retry the same token again (the next retry kills this new token in turn).
    // revokedAt is NOT touched: the window stays anchored to the original rotation.
    await tx.refreshToken.updateMany({
      where: { id: presented.id },
      data: { replacedById: newId },
    });
    return raw;
  }

  /**
   * A replaced / revoked refresh token was presented that is not a valid retry: reuse means this
   * refresh-token family is compromised. Under the SAME user-row lock as rotation, retry and
   * logout (so a concurrent transaction cannot slip a fresh token past this statement) revoke
   * ONLY that family. tokenVersion is NOT touched (it stays reserved for password reset / change,
   * logout-all and deletion), so other devices of the user are unaffected and a replay of a dead
   * token can never log the user out elsewhere.
   *
   * The thief's already-issued access token (claim `fid` = the family id) is killed through the
   * revoked-family set in Redis, with the access-token TTL; the JWT strategy and the chat
   * handshake reject it. If Redis is down that check is skipped (and logged): the access token
   * then lives at most JWT_ACCESS_TTL, refresh is already revoked.
   *
   * Side effects (Redis entry, socket close, warning) only happen when this call actually
   * revoked something (count > 0). Replaying a token of an already revoked family is a plain 401.
   */
  private async rejectReusedToken(familyId: string, userId: string, now: Date): Promise<never> {
    const revoked = await this.prisma.$transaction(async (tx) => {
      await this.store.lockUserRow(tx, userId);
      const result = await tx.refreshToken.updateMany({
        where: { familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      return result.count;
    });
    if (revoked > 0) {
      // After the commit: a slow Redis must never hold the user-row lock / a DB transaction open.
      await this.tokenBlacklist.revokeFamily(familyId, this.store.accessTtlSeconds);
      this.sessionEvents.emitSessionRevoked({ userId, sessionId: familyId });
      this.logger.warn(`Refresh token reuse detected for user ${userId}; family revoked`);
    }
    throw new UnauthorizedException('Invalid refresh token');
  }

  /**
   * Issue the successor refresh token inside one transaction that first LOCKS the user row.
   * revokeAllSessions / logout / a password reset take that same lock, so they either finish
   * before we look (token revoked: claim fails) or wait for us and then revoke the token we
   * just created. Returns the raw token with the tokenVersion read under the lock, or null when
   * the claim is lost and the token is not a valid lost-response retry either.
   */
  private async rotate(
    existing: ExistingRefreshToken,
    user: IssuableUser,
    now: Date
  ): Promise<IssuedRefreshToken | null> {
    const newId = crypto.randomUUID();
    return this.prisma.$transaction(async (tx) => {
      const tokenVersion = await this.lockAndCheckUser(tx, existing.userId, user);

      // Atomic claim: only one request can win a given token
      const claim = await tx.refreshToken.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: now, replacedById: newId },
      });
      if (claim.count !== 1) {
        // Lost the claim: the token was rotated by a concurrent request while we waited for the
        // lock. Re-check under the lock whether it now qualifies as a lost-response retry (its
        // successor exists and is unused, inside the window) before treating it as reuse.
        const raw = await this.retryWithinLock(tx, existing, now);
        return raw === null ? null : { raw, tokenVersion };
      }

      const raw = await this.store.storeRefreshToken(
        existing.userId,
        existing.familyId,
        newId,
        existing.familyExpiresAt,
        now,
        tx
      );
      return { raw, tokenVersion };
    });
  }
}
