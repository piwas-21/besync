/**
 * Redis Module
 *
 * Provides Redis connectivity, the token blacklist and per-account login backoff
 *
 * @module Common/Redis
 */

import { Global, Module } from '@nestjs/common';
import { RedisService } from './redis.service';
import { TokenBlacklistService } from './token-blacklist.service';
import { LoginBackoffService } from './login-backoff.service';

@Global()
@Module({
  providers: [RedisService, TokenBlacklistService, LoginBackoffService],
  exports: [RedisService, TokenBlacklistService, LoginBackoffService],
})
export class RedisModule {}
