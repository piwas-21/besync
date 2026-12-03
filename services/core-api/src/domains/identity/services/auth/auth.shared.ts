/**
 * Constants, types and small helpers shared by the auth collaborators.
 *
 * @module Identity/Auth
 */

import * as bcrypt from 'bcrypt';
import * as crypto from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { withDerivedPhotoVerified } from '../photo-verification';

// Token expiration times
export const EMAIL_VERIFICATION_EXPIRY_HOURS = 24;
export const PASSWORD_RESET_EXPIRY_HOURS = 1;
export const RESEND_COOLDOWN_MINUTES = 5;

// Per-address caps on outgoing mail (answered silently, see generic responses below)
export const MAIL_REQUESTS_PER_HOUR = 3;
export const MAIL_WINDOW_SECONDS = 60 * 60;

/** bcrypt cost of stored password hashes and of the dummy hash below. */
export const PASSWORD_HASH_COST = 12;

/**
 * A cost-12 bcrypt hash of a random value, made once per process at module load. Compared
 * against when the email is unknown so the response time does not reveal whether the account
 * exists. No known input matches it.
 */
export const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  crypto.randomBytes(32).toString('hex'),
  PASSWORD_HASH_COST
);

export const UNKNOWN_IP = 'unknown';

export const GENERIC_REGISTER_ERROR =
  'We could not create an account with these details. If you already have an account, sign in or reset your password.';
export const GENERIC_VERIFICATION_MESSAGE =
  'If the email exists, a verification link has been sent';
export const GENERIC_RESET_MESSAGE = 'If the email exists, a password reset link has been sent';
export const SOCIAL_LINK_REQUIRED_MESSAGE =
  'An account with this email already exists. Sign in with your email and password, verify your email, and link this social account from there.';

export interface SessionTokens {
  /** Short-lived access JWT (kept as `token` for existing clients). */
  token: string;
  /** Opaque rotating refresh token. */
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
}

export interface IssuableUser {
  id: string;
  tokenVersion?: number | null;
}

/** A freshly issued raw refresh token plus the tokenVersion read under the user-row lock. */
export interface IssuedRefreshToken {
  raw: string;
  tokenVersion: number;
}

export function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2002';
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/** The refresh-token row fields the rotation logic needs. */
export interface ExistingRefreshToken {
  id: string;
  userId: string;
  familyId: string;
  familyExpiresAt: Date;
}

/**
 * Reject suspended, banned or deleted accounts (safety enforcement).
 */
export function assertAccountActive(accountStatus: string): void {
  if (accountStatus !== 'ACTIVE') {
    throw new ForbiddenException('Account is not active');
  }
}

/**
 * Remove sensitive fields; photoVerified is the derived value (bound to the
 * lead photo) and the internal photoVerifiedPhotoId is not sent to clients.
 */
export async function sanitizeUser(prisma: PrismaService, user: any) {
  // the omitted secrets are dropped on purpose
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, tokenVersion, googleSub, appleSub, ...sanitized } = user;
  return withDerivedPhotoVerified(prisma, sanitized);
}
