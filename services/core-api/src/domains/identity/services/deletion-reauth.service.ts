/**
 * Deletion Re-authentication
 *
 * Account deletion needs PROOF of recent authentication on top of the bearer token (a stolen or
 * left-open session must not be able to erase an account):
 *  - password accounts: the current password, or
 *  - social accounts: a FRESH ID token (issued at most 5 minutes ago) of a provider that is linked
 *    to the account. The token is verified with the same verifier as social login and its `sub`
 *    must be the one stored on the user.
 *
 * Wrong proof counts toward a per-USER lockout (5 failures / 15 min -> 15 min lock, doubling per
 * repeat, max 1 h), so a hijacked session cannot guess the password. Missing proof is a plain 401
 * (no guess was made, nothing is counted).
 *
 * @module Identity/Gdpr
 */

import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { BackoffPolicy, LoginBackoffService } from '../../../common/redis/login-backoff.service';
import { DeleteAccountDto } from '../dto/gdpr.dto';
import { SocialProvider } from '../dto/social-login.dto';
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
  'Confirm it is you to delete your account: send your password, or (if you signed in with Google or Apple) a fresh sign-in token from that provider.';
export const WRONG_PASSWORD_MESSAGE =
  'Incorrect password. If you signed in with Google or Apple and never set a password, confirm with that provider instead.';
export const STALE_TOKEN_MESSAGE =
  'Your sign-in confirmation is too old. Sign in with your provider again and retry.';
export const NOT_LINKED_MESSAGE =
  'This Google/Apple account is not linked to your BeSync account.';

/**
 * `iat` (seconds) of a JWT, or null. Only called AFTER the token's signature was verified, so the
 * claim is trustworthy; this does not verify anything itself.
 */
export function readIssuedAtSeconds(jwt: string): number | null {
  try {
    const payload = JSON.parse(Buffer.from(jwt.split('.')[1] ?? '', 'base64url').toString('utf8')) as {
      iat?: unknown;
    };
    return typeof payload.iat === 'number' && Number.isFinite(payload.iat) ? payload.iat : null;
  } catch {
    return null;
  }
}

@Injectable()
export class DeletionReauthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly socialVerifier: SocialTokenVerifier,
    private readonly backoff: LoginBackoffService,
  ) {}

  /**
   * Resolves when the proof is valid; throws 401/403 (wrong or missing proof), 429 (locked) or 404.
   */
  async assertRecentAuth(userId: string, proof: DeleteAccountDto = {}): Promise<void> {
    await this.backoff.assertNotLocked(DELETE_REAUTH_SCOPE, userId);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true, googleSub: true, appleSub: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const hasPassword = typeof proof.password === 'string' && proof.password.length > 0;
    const hasSocial = Boolean(proof.socialProvider && proof.idToken);
    if (!hasPassword && !hasSocial) {
      throw new UnauthorizedException(REAUTH_REQUIRED_MESSAGE);
    }

    try {
      if (hasPassword) {
        await this.checkPassword(proof.password as string, user.passwordHash);
      } else {
        await this.checkSocial(proof.socialProvider as SocialProvider, proof.idToken as string, user);
      }
    } catch (error) {
      if (error instanceof UnauthorizedException || error instanceof ForbiddenException) {
        await this.backoff.recordFailure(DELETE_REAUTH_SCOPE, userId, DELETE_REAUTH_POLICY);
      }
      throw error;
    }

    await this.backoff.reset(DELETE_REAUTH_SCOPE, userId);
  }

  private async checkPassword(password: string, passwordHash: string): Promise<void> {
    if (!(await bcrypt.compare(password, passwordHash))) {
      throw new UnauthorizedException(WRONG_PASSWORD_MESSAGE);
    }
  }

  private async checkSocial(
    provider: SocialProvider,
    idToken: string,
    user: { googleSub: string | null; appleSub: string | null },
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
  }
}
