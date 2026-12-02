/**
 * Session revocation: logout, logout-everywhere, revoke-all and session currency checks.
 * Plain collaborator of AuthService (not a Nest provider), built from the same dependencies.
 *
 * @module Identity/Auth
 */

import { Logger } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { TokenBlacklistService } from '../../../../common/redis/token-blacklist.service';
import { SessionEventsService } from '../session-events.service';
import type { Prisma } from '../../../../../prisma/generated/prisma/client';
import { SessionStore } from './session-store';
import { hashToken } from './auth.shared';

export class SessionRevocation {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: SessionStore,
    private readonly tokenBlacklist: TokenBlacklistService,
    private readonly sessionEvents: SessionEventsService,
    private readonly logger: Logger
  ) {}

  /**
   * Logout: end this session. Revokes its refresh-token family, blacklists the access
   * token's jti and closes the sockets that were authenticated with this session.
   */
  async logout(
    userId: string,
    session: { jti?: string; sessionId?: string; refreshToken?: string } = {}
  ) {
    const { jti, sessionId, refreshToken } = session;
    const now = new Date();

    const familyIds = new Set<string>();
    if (sessionId) familyIds.add(sessionId);
    if (refreshToken) {
      const record = await this.prisma.refreshToken.findUnique({
        where: { tokenHash: hashToken(refreshToken) },
      });
      if (record && record.userId === userId) familyIds.add(record.familyId);
    }

    if (familyIds.size > 0) {
      // Same user-row lock as a refresh rotation and revokeAllSessions, in one transaction:
      // a rotation in flight either finishes first (and its new token is revoked here) or
      // waits for us (and then finds its token revoked), so no token survives the logout.
      await this.prisma.$transaction(async (tx) => {
        await this.store.lockUserRow(tx, userId);
        for (const familyId of familyIds) {
          await tx.refreshToken.updateMany({
            where: { familyId, userId, revokedAt: null },
            data: { revokedAt: now },
          });
        }
      });
    }
    if (jti) {
      await this.tokenBlacklist.blacklistToken(jti, this.store.accessTtlSeconds);
    }
    if (sessionId) {
      this.sessionEvents.emitSessionRevoked({ userId, sessionId });
    }
    return { success: true, message: 'Logged out successfully' };
  }

  /** "Log out everywhere": revoke every session of the user. */
  async logoutAll(userId: string) {
    await this.revokeAllSessions(userId);
    return { success: true, message: 'Logged out of all devices' };
  }

  /**
   * Revoke every session of a user: bump tokenVersion (every access token stops being
   * valid on its next request) and revoke all refresh tokens, then close their sockets.
   * Used by logout-all and account deletion.
   *
   * `alsoInTransaction`: further writes that must succeed or fail together with the revoke
   * (account deletion passes the status update, so a failed revoke fails the deletion). The
   * sockets are only closed once the transaction has committed.
   */
  async revokeAllSessions(
    userId: string,
    alsoInTransaction: Prisma.PrismaPromise<unknown>[] = []
  ): Promise<void> {
    await this.prisma.$transaction([
      ...alsoInTransaction,
      this.prisma.user.update({
        where: { id: userId },
        data: { tokenVersion: { increment: 1 } },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    this.sessionEvents.emitSessionRevoked({ userId });
    this.logger.log(`All sessions revoked for user ${userId}`);
  }

  /**
   * True when the user is ACTIVE and the access token's `tv` claim is the current
   * tokenVersion. Used by the chat handshake (the HTTP strategy does the same inline).
   */
  async isSessionCurrent(userId: string, tokenVersion: unknown): Promise<boolean> {
    if (typeof tokenVersion !== 'number') return false;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { tokenVersion: true, accountStatus: true },
    });
    return !!user && user.accountStatus === 'ACTIVE' && user.tokenVersion === tokenVersion;
  }
}
