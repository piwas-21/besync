/**
 * Token Blacklist Service
 *
 * Manages JWT token blacklist in Redis for logout functionality
 *
 * @module Common/Redis
 */

import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from './redis.service';

const BLACKLIST_PREFIX = 'token:blacklist:';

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
      this.logger.warn('Redis not connected, token blacklist disabled');
      return;
    }

    const key = `${BLACKLIST_PREFIX}${jti}`;
    await this.redisService.set(key, '1', expiresInSeconds);
    this.logger.debug(`Token ${jti} blacklisted for ${expiresInSeconds}s`);
  }

  /**
   * Check if a token is blacklisted
   * @param jti - JWT ID to check
   * @returns true if blacklisted, false otherwise
   */
  async isBlacklisted(jti: string): Promise<boolean> {
    if (!this.redisService.isConnected()) {
      // If Redis is down, allow tokens (fail open for availability)
      return false;
    }

    const key = `${BLACKLIST_PREFIX}${jti}`;
    return this.redisService.exists(key);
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
