/**
 * Handshake authentication of the chat gateway: JWT verification plus the revocation checks.
 * A plain class owned by the gateway (not a Nest provider). A thrown error (bad signature,
 * expired token, lookup failure) is left to the caller, which answers "Authentication failed".
 *
 * @module Communication/Chat
 */

import type { JwtService } from '@nestjs/jwt';
import type { ChatService } from '../services/chat.service';
import type { TokenBlacklistService } from '../../../common/redis/token-blacklist.service';
import type { AuthService } from '../../identity/services/auth.service';

export type HandshakeVerdict = { userId: string; sid?: string } | { rejected: string };

export class ChatConnectionAuth {
  constructor(
    private readonly jwtService: JwtService,
    private readonly tokenBlacklist: TokenBlacklistService,
    private readonly chatService: ChatService,
    private readonly authService: AuthService
  ) {}

  async verify(token: string): Promise<HandshakeVerdict> {
    const payload = this.jwtService.verify(token);
    const userId = payload.sub;

    if (payload.jti && (await this.tokenBlacklist.isBlacklisted(payload.jti))) {
      return { rejected: 'Token has been revoked' };
    }
    // Family revoked after a reuse detection (compromised refresh chain)
    if (payload.fid && (await this.tokenBlacklist.isFamilyRevoked(payload.fid))) {
      return { rejected: 'Session has been revoked' };
    }
    if (!(await this.chatService.isAccountActive(userId))) {
      return { rejected: 'Account is not active' };
    }
    // Revocation that does not depend on Redis: `tv` must be the user's current tokenVersion
    if (!(await this.authService.isSessionCurrent(userId, payload.tv))) {
      return { rejected: 'Session has been revoked' };
    }
    return { userId, sid: payload.sid };
  }
}
