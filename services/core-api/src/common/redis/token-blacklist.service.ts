/**
 * Token Blacklist Service
 *
 * Manages the JWT jti blacklist in Redis for logout.
 *
 * The blacklist is a best-effort fast path for single-token logout. It is NOT the
 * revocation guarantee: every access token also carries the user's `tv` (token
 * version), which the JWT strategy and the chat handshake compare against the
 * database on every request. So when Redis is down, a skipped jti check is logged
 * loudly and the tokenVersion check (DB) still rejects every token revoked by
 * password reset, "log out everywhere" or account deletion.
 *
 * @module Common/Redis
 */

import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from './redis.service';

const BLACKLIST_PREFIX = 'token:blacklist:';
const FAMILY_PREFIX = 'token:revoked-family:';

@Injectable()
export class TokenBlacklistService {
  private readonly logger = new Logger(TokenBlacklistService.name);

  constructor(private readonly redisService: RedisService) {}

  /**
   * Add a token to the blacklist
   * @param jti - JWT ID (unique identifier for the token)
   * @param expiresInSeconds - Time until token expires (to auto-cleanup)
   */
  async blacklistToken(jti: string, expiresInSeconds: number): Promise<void> {
    if (!this.redisService.isConnected()) {
      this.logger.error(
        'Redis not connected: access token could not be blacklisted; it stays valid until it expires'
      );
      return;
    }

    try {
      const key = `${BLACKLIST_PREFIX}${jti}`;
      await this.redisService.set(key, '1', expiresInSeconds);
      this.logger.debug(`Token ${jti} blacklisted for ${expiresInSeconds}s`);
    } catch (error) {
      this.logger.error('Failed to blacklist token; it stays valid until it expires', error);
    }
  }

  /**
   * Check if a token is blacklisted.
   *
   * When Redis cannot answer this returns false AFTER logging an error: callers
   * must (and do) also enforce the tokenVersion claim from the database.
   */
  async isBlacklisted(jti: string): Promise<boolean> {
    if (!this.redisService.isConnected()) {
      this.logger.error(
        'Redis not connected: jti blacklist check skipped, relying on the tokenVersion check'
      );
      return false;
    }

    try {
      return await this.redisService.exists(`${BLACKLIST_PREFIX}${jti}`);
    } catch (error) {
      this.logger.error('jti blacklist check failed, relying on the tokenVersion check', error);
      return false;
    }
  }

  /**
   * Mark a refresh-token family as revoked after a reuse detection, so access tokens carrying
   * that family id (`fid`) stop working immediately instead of living out their TTL.
   * @param expiresInSeconds - the access-token TTL (nothing older can still be valid)
   */
  async revokeFamily(familyId: string, expiresInSeconds: number): Promise<void> {
    if (!this.redisService.isConnected()) {
      this.logger.error(
        'Redis not connected: revoked family not recorded; its access tokens live until they expire'
      );
      return;
    }
    try {
      await this.redisService.set(`${FAMILY_PREFIX}${familyId}`, '1', expiresInSeconds);
    } catch (error) {
      this.logger.error(
        'Failed to record revoked family; its access tokens live until they expire',
        error
      );
    }
  }

  /**
   * True when the family was revoked by a reuse detection. If Redis cannot answer this logs an
   * error and returns false: the worst case is a thief's access token living at most
   * JWT_ACCESS_TTL, while tokenVersion and refresh-token revocation still hold.
   */
  async isFamilyRevoked(familyId: string): Promise<boolean> {
    if (!this.redisService.isConnected()) {
      this.logger.error('Redis not connected: revoked-family check skipped');
      return false;
    }
    try {
      return await this.redisService.exists(`${FAMILY_PREFIX}${familyId}`);
    } catch (error) {
      this.logger.error('Revoked-family check failed, skipping it', error);
      return false;
    }
  }

  /**
   * Remove a token from the blacklist (if needed)
   */
  async removeFromBlacklist(jti: string): Promise<void> {
    if (!this.redisService.isConnected()) return;

    const key = `${BLACKLIST_PREFIX}${jti}`;
    await this.redisService.del(key);
  }
}
