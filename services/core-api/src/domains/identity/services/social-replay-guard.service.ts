/**
 * Social Replay Guard
 *
 * A Google / Apple ID token that was stolen (logs, a proxy, a rooted device) is a bearer
 * credential until it expires. Two independent checks close that gap, both run AFTER the
 * signature check and BEFORE anything is written:
 *
 *  1. Nonce. The app asks `POST /auth/social/nonce` for a server-issued single-use nonce, hands it
 *     to the provider (it ends up in the token's `nonce` claim) and sends it again with the token.
 *     The nonce record is consumed atomically (so it can be used once, on any instance), must have
 *     been issued for the same purpose (login / link / delete) and, for link and delete, to the
 *     same user, and the token's claim must equal it (Apple may carry sha256(nonce) instead).
 *  2. Token burn. Every token that passes is remembered (a hash, never the token) until a minute
 *     after it expires; presenting it again is refused. This also covers clients that send no nonce.
 *
 * Old app versions send no nonce, so a nonce is optional until SOCIAL_NONCE_REQUIRED=true. Redis
 * down in a production-like environment: nonce handling fails closed (503: an instance-local nonce
 * store would let a replay through another instance), the token burn degrades to per-instance
 * memory with the usual rate-limited warning from RecordStoreService.
 *
 * Neither tokens nor nonces are ever logged.
 *
 * @module Identity/Auth
 */

import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import { RedisService } from '../../../common/redis/redis.service';
import { isProductionLike } from '../config/runtime-env';
import { SocialPurpose } from '../dto/social-login.dto';
import { SocialProfile } from './social-token-verifier.service';

export const SOCIAL_TOKEN_REUSED_MESSAGE = 'This sign-in was already used. Please sign in again.';
export const SOCIAL_NONCE_INVALID_MESSAGE = 'Sign-in expired or did not match. Please try again.';
export const SOCIAL_NONCE_REQUIRED_MESSAGE = 'Please update the app to continue.';
export const SOCIAL_NONCE_UNAVAILABLE_MESSAGE =
  'We cannot verify this sign-in safely right now. Please try again in a few minutes.';

export const SOCIAL_TOKEN_REUSED_CODE = 'SOCIAL_TOKEN_REUSED';
export const SOCIAL_NONCE_INVALID_CODE = 'SOCIAL_NONCE_INVALID';
export const SOCIAL_NONCE_REQUIRED_CODE = 'SOCIAL_NONCE_REQUIRED';

/** How long an issued nonce stays valid. */
export const SOCIAL_NONCE_TTL_SECONDS = 300;
const NONCE_BYTES = 32;
/** A burned token is remembered until it has expired plus this margin (clock skew). */
const TOKEN_MEMORY_MARGIN_SECONDS = 60;
const MIN_TOKEN_MEMORY_SECONDS = 60;
/** Upper bound (and the value used when the token carries no `exp`): 1 h token + the margin. */
const MAX_TOKEN_MEMORY_SECONDS = 3600 + TOKEN_MEMORY_MARGIN_SECONDS;

export interface AssertFreshContext {
  purpose: SocialPurpose;
  /** The signed-in user for link / delete; omitted for login. */
  userId?: string;
  /** The nonce the client says it put into the token. */
  nonce?: string;
}

export interface IssuedNonce {
  nonce: string;
  expiresIn: number;
}

const sha256Hex = (value: string): string =>
  crypto.createHash('sha256').update(value).digest('hex');

/** 401 with a machine-readable `code` next to the message, so the app can map it. */
function replayError(code: string, message: string): UnauthorizedException {
  return new UnauthorizedException({ statusCode: 401, error: 'Unauthorized', code, message });
}

@Injectable()
export class SocialReplayGuard {
  constructor(
    private readonly records: RecordStoreService,
    private readonly redis: RedisService,
    private readonly config: ConfigService
  ) {}

  /** Issue a single-use nonce for `purpose` (bound to `userId` for link / delete). */
  async issueNonce(purpose: SocialPurpose, userId?: string): Promise<IssuedNonce> {
    this.assertNonceStoreAvailable();
    const nonce = crypto.randomBytes(NONCE_BYTES).toString('base64url');
    const key = this.nonceKey(nonce);
    const shared = await this.records.create(
      key,
      { purpose, userId: userId ?? '' },
      SOCIAL_NONCE_TTL_SECONDS * 1000
    );
    if (!shared && this.isProductionLike()) {
      // The Redis write failed: a nonce only this instance knows would fail later on another one
      // with a misleading 401. Drop the local copy and say so now.
      await this.records.delete(key);
      throw new ServiceUnavailableException(SOCIAL_NONCE_UNAVAILABLE_MESSAGE);
    }
    return { nonce, expiresIn: SOCIAL_NONCE_TTL_SECONDS };
  }

  /**
   * Resolves when `idToken` (already verified into `profile`) may be used for `ctx.purpose`;
   * throws 401 SOCIAL_NONCE_INVALID / SOCIAL_NONCE_REQUIRED / SOCIAL_TOKEN_REUSED, or 503 when a
   * nonce was sent but cannot be checked safely.
   */
  async assertFresh(
    profile: SocialProfile,
    idToken: string,
    ctx: AssertFreshContext
  ): Promise<void> {
    const nonceVerified = ctx.nonce ? await this.verifyNonce(profile, ctx.nonce, ctx) : false;
    if (!nonceVerified && this.nonceRequired()) {
      throw replayError(SOCIAL_NONCE_REQUIRED_CODE, SOCIAL_NONCE_REQUIRED_MESSAGE);
    }
    await this.burnToken(profile, idToken);
  }

  // ------------------------------------------------------------------

  /** True when the nonce was issued for this request and the token carries it. */
  private async verifyNonce(
    profile: SocialProfile,
    nonce: string,
    ctx: AssertFreshContext
  ): Promise<boolean> {
    this.assertNonceStoreAvailable();
    // Consumed before anything else is compared: a wrong guess cannot be retried either.
    const record = await this.records.consume(this.nonceKey(nonce));
    if (!record || record.purpose !== ctx.purpose || record.userId !== (ctx.userId ?? '')) {
      throw replayError(SOCIAL_NONCE_INVALID_CODE, SOCIAL_NONCE_INVALID_MESSAGE);
    }
    // Apple on a device that cannot embed a nonce says so in the (signed) token: nothing to
    // compare, unless the token carries a nonce claim after all.
    if (profile.nonceSupported === false && profile.nonce === undefined) return false;
    if (profile.nonce !== nonce && profile.nonce !== sha256Hex(nonce)) {
      throw replayError(SOCIAL_NONCE_INVALID_CODE, SOCIAL_NONCE_INVALID_MESSAGE);
    }
    return true;
  }

  private async burnToken(profile: SocialProfile, idToken: string): Promise<void> {
    const key = `social:idt:${profile.provider}:${sha256Hex(idToken)}`;
    const claimed = await this.records.claimOnce(key, this.tokenMemoryMs(profile.expiresAt));
    if (!claimed) {
      throw replayError(SOCIAL_TOKEN_REUSED_CODE, SOCIAL_TOKEN_REUSED_MESSAGE);
    }
  }

  /** exp - now + margin, clamped to [60 s, 3660 s]; no `exp` means the upper bound. */
  private tokenMemoryMs(expiresAt: number | undefined): number {
    if (expiresAt === undefined || !Number.isFinite(expiresAt)) {
      return MAX_TOKEN_MEMORY_SECONDS * 1000;
    }
    const seconds = Math.ceil(expiresAt - Date.now() / 1000) + TOKEN_MEMORY_MARGIN_SECONDS;
    return Math.min(Math.max(seconds, MIN_TOKEN_MEMORY_SECONDS), MAX_TOKEN_MEMORY_SECONDS) * 1000;
  }

  /** Fail closed: a nonce kept in one instance's memory could be replayed through another. */
  private assertNonceStoreAvailable(): void {
    if (this.isProductionLike() && !this.redis.isConnected()) {
      throw new ServiceUnavailableException(SOCIAL_NONCE_UNAVAILABLE_MESSAGE);
    }
  }

  private isProductionLike(): boolean {
    return isProductionLike(this.config.get<string>('NODE_ENV'));
  }

  private nonceRequired(): boolean {
    return (this.config.get<string>('SOCIAL_NONCE_REQUIRED') ?? '').trim().toLowerCase() === 'true';
  }

  private nonceKey(nonce: string): string {
    return `social:nonce:${sha256Hex(nonce)}`;
  }
}
