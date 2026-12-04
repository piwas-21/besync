/**
 * Deletion Re-authentication
 *
 * Account deletion needs PROOF of recent authentication on top of the bearer token (a stolen or
 * left-open session must not be able to erase an account). Exactly ONE kind of proof is accepted,
 * decided by the account (users.has_password), never by what the caller prefers:
 *  - accounts WITH a password: the current password. A social token is refused, even if a provider
 *    is linked.
 *  - social-only accounts (has_password false): a FRESH ID token (issued at most 5 minutes ago) of
 *    a provider that is linked to the account. The token is verified with the same verifier as
 *    social login and its `sub` must be the one stored on the user.
 *
 * That token is single-use (SocialReplayGuard): a reused token, or a nonce that was not issued for
 * this user, is refused with a 401 like any other wrong proof.
 *
 * Wrong proof counts toward a per-USER lockout (5 failures / 15 min -> 15 min lock, doubling per
 * repeat, max 1 h), so a hijacked session cannot guess the password. Missing proof or the wrong
 * KIND of proof is a plain 401 (no guess was made, nothing is counted).
 *
 * Fails CLOSED: in a production-like environment, while Redis is down the lockout state would only
 * live in one process's memory (an attacker could simply spread guesses over instances), so deletion
 * answers 503 until Redis is back.
 *
 * @module Identity/Gdpr
 */

import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { BackoffPolicy, LoginBackoffService } from '../../../common/redis/login-backoff.service';
import { RedisService } from '../../../common/redis/redis.service';
import { isProductionLike } from '../config/runtime-env';
import { DeleteAccountDto } from '../dto/gdpr.dto';
import { SocialProvider, SocialPurpose } from '../dto/social-login.dto';
import { SOCIAL_NONCE_REQUIRED_CODE, SocialReplayGuard } from './social-replay-guard.service';
import { SocialTokenVerifier } from './social-token-verifier.service';

/** Backoff scope for failed deletion proofs (identifier = user id). */
export const DELETE_REAUTH_SCOPE = 'gdpr-delete';

export const DELETE_REAUTH_POLICY: BackoffPolicy = {
  maxFailures: 5,
  windowSeconds: 15 * 60,
  baseLockSeconds: 15 * 60,
  maxLockSeconds: 60 * 60,
};

/** A social ID token older than this does not count as "just signed in". */
export const MAX_SOCIAL_TOKEN_AGE_SECONDS = 5 * 60;
/** Tolerated clock difference between the provider and this server. */
const CLOCK_SKEW_SECONDS = 60;

export const REAUTH_REQUIRED_MESSAGE =
  'Confirm it is you to delete your account: send your password (accounts that only sign in with Google or Apple: a fresh sign-in token from that provider).';
export const WRONG_PASSWORD_MESSAGE = 'Incorrect password.';
/**
 * Wrong password on an account with a linked Google/Apple identity. Older social sign-ups stored a
 * random password hash the user never saw (has_password true), which cannot be told apart from a
 * real password, so the hint is given to every linked account.
 */
export const WRONG_PASSWORD_LINKED_MESSAGE =
  'Incorrect password. If you signed up with Google or Apple and never set a password, use "Forgot password" to set one first.';
export const STALE_TOKEN_MESSAGE =
  'Your sign-in confirmation is too old. Sign in with your provider again and retry.';
export const USE_PASSWORD_MESSAGE =
  'This account has a password: enter your password to delete it.';
export const USE_SOCIAL_MESSAGE =
  'This account signs in with Google or Apple: confirm with that provider, or set a password with "Forgot password" first.';
export const UNAVAILABLE_MESSAGE =
  'We cannot verify account deletion safely right now. Please try again in a few minutes.';
export const NOT_LINKED_MESSAGE = 'This Google/Apple account is not linked to your BeSync account.';

/**
 * `iat` (seconds) of a JWT, or null. Only called AFTER the token's signature was verified, so the
 * claim is trustworthy; this does not verify anything itself.
 */
export function readIssuedAtSeconds(jwt: string): number | null {
  try {
    const payload = JSON.parse(
      Buffer.from(jwt.split('.')[1] ?? '', 'base64url').toString('utf8')
    ) as {
      iat?: unknown;
    };
    return typeof payload.iat === 'number' && Number.isFinite(payload.iat) ? payload.iat : null;
  } catch {
    return null;
  }
}

/** The replay guard's "send a nonce" refusal: nothing was guessed, so it is not a wrong proof. */
function isNonceRequiredError(error: unknown): boolean {
  if (!(error instanceof UnauthorizedException)) return false;
  const body = error.getResponse();
  return (
    typeof body === 'object' &&
    body !== null &&
    (body as { code?: unknown }).code === SOCIAL_NONCE_REQUIRED_CODE
  );
}

interface ReauthUser {
  passwordHash: string;
  hasPassword: boolean;
  googleSub: string | null;
  appleSub: string | null;
}

/** The account decides the kind of proof. Nothing was guessed, so nothing is counted. */
function assertProofKind(accountHasPassword: boolean, proof: DeleteAccountDto): void {
  const hasPassword = typeof proof.password === 'string' && proof.password.length > 0;
  const hasSocial = Boolean(proof.socialProvider && proof.idToken);
  if (!hasPassword && !hasSocial) {
    throw new UnauthorizedException(REAUTH_REQUIRED_MESSAGE);
  }
  if (accountHasPassword && !hasPassword) {
    throw new UnauthorizedException(USE_PASSWORD_MESSAGE);
  }
  if (!accountHasPassword && !hasSocial) {
    throw new UnauthorizedException(USE_SOCIAL_MESSAGE);
  }
}

@Injectable()
export class DeletionReauthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly socialVerifier: SocialTokenVerifier,
    private readonly backoff: LoginBackoffService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
    private readonly socialReplay: SocialReplayGuard
  ) {}

  /**
   * Resolves when the proof is valid; throws 401/403 (wrong or missing proof), 429 (locked) or 404.
   */
  async assertRecentAuth(userId: string, proof: DeleteAccountDto = {}): Promise<void> {
    if (isProductionLike(this.config.get<string>('NODE_ENV')) && !this.redis.isConnected()) {
      throw new ServiceUnavailableException(UNAVAILABLE_MESSAGE);
    }
    await this.backoff.assertNotLocked(DELETE_REAUTH_SCOPE, userId);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true, hasPassword: true, googleSub: true, appleSub: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    assertProofKind(user.hasPassword, proof);

    try {
      await this.checkProof(userId, user, proof);
    } catch (error) {
      await this.recordWrongProof(userId, error);
      throw error;
    }

    await this.backoff.reset(DELETE_REAUTH_SCOPE, userId);
  }

  private checkProof(userId: string, user: ReauthUser, proof: DeleteAccountDto): Promise<void> {
    if (user.hasPassword) {
      return this.checkPassword(
        proof.password as string,
        user.passwordHash,
        Boolean(user.googleSub || user.appleSub)
      );
    }
    return this.checkSocial(
      userId,
      proof.socialProvider as SocialProvider,
      proof.idToken as string,
      proof.nonce,
      user
    );
  }

  private async recordWrongProof(userId: string, error: unknown): Promise<void> {
    // An old app that sends no nonce while one is required made no guess: not counted, so
    // retrying cannot lock the account out (like any other missing proof).
    if (isNonceRequiredError(error)) return;
    if (error instanceof UnauthorizedException || error instanceof ForbiddenException) {
      await this.backoff.recordFailure(DELETE_REAUTH_SCOPE, userId, DELETE_REAUTH_POLICY);
    }
  }

  private async checkPassword(
    password: string,
    passwordHash: string,
    hasLinkedProvider: boolean
  ): Promise<void> {
    if (!(await bcrypt.compare(password, passwordHash))) {
      throw new UnauthorizedException(
        hasLinkedProvider ? WRONG_PASSWORD_LINKED_MESSAGE : WRONG_PASSWORD_MESSAGE
      );
    }
  }

  private async checkSocial(
    userId: string,
    provider: SocialProvider,
    idToken: string,
    nonce: string | undefined,
    user: { googleSub: string | null; appleSub: string | null }
  ): Promise<void> {
    // Signature, audience, issuer and expiry; throws 400/401 on anything invalid.
    const profile = await this.socialVerifier.verify(provider, idToken);

    const issuedAt = readIssuedAtSeconds(idToken);
    const ageSeconds = issuedAt === null ? Infinity : Date.now() / 1000 - issuedAt;
    if (ageSeconds > MAX_SOCIAL_TOKEN_AGE_SECONDS || ageSeconds < -CLOCK_SKEW_SECONDS) {
      throw new UnauthorizedException(STALE_TOKEN_MESSAGE);
    }

    const linkedSub = provider === SocialProvider.GOOGLE ? user.googleSub : user.appleSub;
    if (!linkedSub || linkedSub !== profile.sub) {
      throw new ForbiddenException(NOT_LINKED_MESSAGE);
    }

    // Replay protection, last: only a token that is otherwise acceptable is burned, so the older
    // errors keep their meaning. A reused token or a bad nonce is a 401 and counts toward the
    // lockout like any other wrong proof (the caller records it).
    await this.socialReplay.assertFresh(profile, idToken, {
      purpose: SocialPurpose.DELETE,
      userId,
      nonce,
    });
  }
}
