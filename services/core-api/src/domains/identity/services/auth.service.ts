/**
 * Authentication Service
 *
 * Handles user registration, login, sessions (short-lived access JWT + rotating
 * refresh token), revocation, social sign-in and email verification.
 *
 * Session model
 *  - Access token: JWT {sub, jti, tv, sid}, 15 min (JWT_ACCESS_TTL). `tv` must equal
 *    User.tokenVersion; bumping it revokes every outstanding access token.
 *  - Refresh token: 32 random bytes (base64url), only its SHA-256 is stored. Rotated on
 *    every use; presenting an already-used one revokes its whole family (theft signal).
 *    `sid` in the access token is the family id, so logout can end exactly one session.
 *
 * @module Identity/Auth
 */

import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { TokenBlacklistService } from '../../../common/redis/token-blacklist.service';
import { LoginBackoffService } from '../../../common/redis/login-backoff.service';
import { EmailService, describeMailError } from './email.service';
import { SessionEventsService } from './session-events.service';
import { SocialTokenVerifier, SocialProfile } from './social-token-verifier.service';
import { SocialReplayGuard } from './social-replay-guard.service';
import { RegisterDto } from '../dto/register.dto';
import { LoginDto } from '../dto/login.dto';
import { SocialLoginDto, SocialProvider, SocialPurpose } from '../dto/social-login.dto';
import { normalizeEmail } from '../dto/normalize-email';
import { ConfigService } from '@nestjs/config';
import { withDerivedPhotoVerified } from './photo-verification';
import type { Prisma } from '../../../../prisma/generated/prisma/client';
import {
  DEFAULT_ACCESS_TTL,
  DEFAULT_REFRESH_TTL,
  DEFAULT_REFRESH_MAX_TTL,
  resolveLostResponseWindowSeconds,
  parseDurationSeconds,
} from '../config/jwt-config';

// Token expiration times
const EMAIL_VERIFICATION_EXPIRY_HOURS = 24;
const PASSWORD_RESET_EXPIRY_HOURS = 1;
const RESEND_COOLDOWN_MINUTES = 5;

// Per-address caps on outgoing mail (answered silently, see generic responses below)
const MAIL_REQUESTS_PER_HOUR = 3;
const MAIL_WINDOW_SECONDS = 60 * 60;

/**
 * A valid cost-12 bcrypt hash of a throw-away value. Compared against when the email is
 * unknown so the response time does not reveal whether the account exists.
 */
const DUMMY_PASSWORD_HASH = '$2b$12$eAuIvsdsCDA4MSl3Fphc4.aHVbP58FIYCywCXh0hMAUz47.smA.SW';

const UNKNOWN_IP = 'unknown';

const GENERIC_REGISTER_ERROR =
  'We could not create an account with these details. If you already have an account, sign in or reset your password.';
const GENERIC_VERIFICATION_MESSAGE = 'If the email exists, a verification link has been sent';
const GENERIC_RESET_MESSAGE = 'If the email exists, a password reset link has been sent';
const SOCIAL_LINK_REQUIRED_MESSAGE =
  'An account with this email already exists. Sign in with your email and password, verify your email, and link this social account from there.';

export interface SessionTokens {
  /** Short-lived access JWT (kept as `token` for existing clients). */
  token: string;
  /** Opaque rotating refresh token. */
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
}

interface IssuableUser {
  id: string;
  tokenVersion?: number | null;
}

/** A freshly issued raw refresh token plus the tokenVersion read under the user-row lock. */
interface IssuedRefreshToken {
  raw: string;
  tokenVersion: number;
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2002';
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlSeconds: number;
  private readonly refreshMaxSeconds: number;
  /** How long after its rotation a replaced refresh token may still be retried (lost response). */
  private readonly lostResponseWindowMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
    private readonly tokenBlacklist: TokenBlacklistService,
    private readonly config: ConfigService,
    private readonly backoff: LoginBackoffService,
    private readonly sessionEvents: SessionEventsService,
    private readonly socialVerifier: SocialTokenVerifier,
    private readonly socialReplay: SocialReplayGuard
  ) {
    this.accessTtlSeconds = parseDurationSeconds(
      this.config.get<string>('JWT_ACCESS_TTL', DEFAULT_ACCESS_TTL)
    );
    this.refreshTtlSeconds = parseDurationSeconds(
      this.config.get<string>('JWT_REFRESH_TTL', DEFAULT_REFRESH_TTL)
    );
    this.refreshMaxSeconds = Math.max(
      this.refreshTtlSeconds,
      parseDurationSeconds(this.config.get<string>('JWT_REFRESH_MAX_TTL', DEFAULT_REFRESH_MAX_TTL))
    );
    // Bounded: at most 7 days and never above JWT_REFRESH_TTL (throws at boot otherwise)
    this.lostResponseWindowMs =
      resolveLostResponseWindowSeconds(
        this.config.get<string>('JWT_LOST_RESPONSE_WINDOW'),
        this.refreshTtlSeconds
      ) * 1000;
  }

  /**
   * Register a new user.
   *
   * A duplicate email gets the same generic error as any other failed registration.
   * The password is always hashed first so the response time does not reveal it either.
   */
  async register(dto: RegisterDto) {
    const email = normalizeEmail(dto.email);
    const passwordHash = await bcrypt.hash(dto.password, 12);

    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new BadRequestException(GENERIC_REGISTER_ERROR);
    }

    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          phoneNumber: dto.phoneNumber,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new BadRequestException(GENERIC_REGISTER_ERROR);
      }
      throw error;
    }

    // Generate and send verification email
    let emailSent = false;
    try {
      const verificationToken = await this.generateVerificationToken(user.id);
      emailSent = await this.emailService.sendVerificationEmail(user.email, verificationToken);
    } catch (error) {
      this.logger.error(`Failed to send verification email: ${describeMailError(error)}`);
    }

    const session = await this.issueSession(user);

    return {
      user: await this.sanitizeUser(user),
      ...session,
      emailVerificationSent: emailSent,
    };
  }

  /**
   * Reject suspended, banned or deleted accounts (safety enforcement).
   */
  private assertAccountActive(accountStatus: string): void {
    if (accountStatus !== 'ACTIVE') {
      throw new ForbiddenException('Account is not active');
    }
  }

  /**
   * Login with email and password
   */
  async login(dto: LoginDto, clientIp: string = UNKNOWN_IP) {
    const email = normalizeEmail(dto.email);
    const ip = clientIp || UNKNOWN_IP;

    // Lockout first: keyed on (email, IP) so an attacker only locks their own address out of
    // the victim's account, plus a high email-wide ceiling. Counts unknown emails too, so it
    // leaks nothing.
    await this.backoff.assertLoginAllowed(email, ip);

    const user = await this.prisma.user.findUnique({ where: { email } });

    // Always run one bcrypt compare, with a dummy hash for unknown emails.
    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH
    );

    if (!user || !isPasswordValid) {
      await this.backoff.recordLoginFailure(email, ip);
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.backoff.recordLoginSuccess(email, ip);
    this.assertAccountActive(user.accountStatus);

    // Update last login
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const session = await this.issueSession(user);

    return {
      user: await this.sanitizeUser(user),
      ...session,
    };
  }

  /**
   * Generate email verification token
   */
  async generateVerificationToken(userId: string): Promise<string> {
    // Generate a random token
    const rawToken = crypto.randomBytes(32).toString('hex');

    // Hash the token for storage (we store the hash, send the raw token)
    const tokenHash = hashToken(rawToken);

    // Set expiration time
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + EMAIL_VERIFICATION_EXPIRY_HOURS);

    // Delete any existing tokens for this user
    await this.prisma.emailVerificationToken.deleteMany({
      where: { userId },
    });

    // Store the hashed token
    await this.prisma.emailVerificationToken.create({
      data: {
        userId,
        token: tokenHash,
        expiresAt,
      },
    });

    return rawToken;
  }

  /**
   * Verify email with token
   */
  async verifyEmail(token: string) {
    // Hash the provided token to compare with stored hash
    const tokenHash = hashToken(token);

    // Find the token
    const verificationToken = await this.prisma.emailVerificationToken.findUnique({
      where: { token: tokenHash },
    });

    if (!verificationToken) {
      throw new BadRequestException('Invalid verification token');
    }

    // Check if expired
    if (new Date() > verificationToken.expiresAt) {
      // Delete expired token
      await this.prisma.emailVerificationToken.delete({
        where: { id: verificationToken.id },
      });
      throw new BadRequestException('Verification token has expired');
    }

    // Update user's email verified status
    await this.prisma.user.update({
      where: { id: verificationToken.userId },
      data: { emailVerified: true },
    });

    // Delete the used token
    await this.prisma.emailVerificationToken.delete({
      where: { id: verificationToken.id },
    });

    return { success: true, message: 'Email verified successfully' };
  }

  /**
   * Resend verification email.
   *
   * Every outcome (unknown address, already verified, cooldown, per-address cap) returns
   * the same generic answer so the endpoint cannot be used to enumerate accounts.
   */
  async resendVerificationEmail(rawEmail: string) {
    const email = normalizeEmail(rawEmail);
    const generic = { success: true, message: GENERIC_VERIFICATION_MESSAGE };

    if (
      !(await this.backoff.consume('resend', email, MAIL_REQUESTS_PER_HOUR, MAIL_WINDOW_SECONDS))
    ) {
      return generic;
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerified) {
      return generic;
    }

    // Cooldown on the last token creation time
    const existingToken = await this.prisma.emailVerificationToken.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });

    if (existingToken) {
      const cooldownTime = new Date();
      cooldownTime.setMinutes(cooldownTime.getMinutes() - RESEND_COOLDOWN_MINUTES);

      if (existingToken.createdAt > cooldownTime) {
        return generic;
      }
    }

    const verificationToken = await this.generateVerificationToken(user.id);
    this.sendInBackground(
      () => this.emailService.sendVerificationEmail(user.email, verificationToken),
      'verification email'
    );

    return generic;
  }

  /**
   * Request password reset - send reset email (generic answer for every address).
   */
  async requestPasswordReset(rawEmail: string) {
    const email = normalizeEmail(rawEmail);
    const generic = { success: true, message: GENERIC_RESET_MESSAGE };

    if (
      !(await this.backoff.consume('forgot', email, MAIL_REQUESTS_PER_HOUR, MAIL_WINDOW_SECONDS))
    ) {
      return generic;
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      return generic;
    }

    // Generate reset token
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);

    // Set expiration time (1 hour)
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + PASSWORD_RESET_EXPIRY_HOURS);

    // Delete any existing tokens for this user
    await this.prisma.passwordResetToken.deleteMany({
      where: { userId: user.id },
    });

    // Store the hashed token
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        token: tokenHash,
        expiresAt,
      },
    });

    // Send in the background so response time does not reveal whether the account exists
    this.sendInBackground(
      () => this.emailService.sendPasswordResetEmail(user.email, rawToken),
      'password reset email'
    );

    return generic;
  }

  /**
   * Reset password with token. Ends every existing session of the user.
   */
  async resetPassword(token: string, newPassword: string) {
    // Hash the provided token to compare with stored hash
    const tokenHash = hashToken(token);

    // Find the token
    const resetToken = await this.prisma.passwordResetToken.findUnique({
      where: { token: tokenHash },
    });

    if (!resetToken) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    // Check if expired
    if (new Date() > resetToken.expiresAt) {
      // Delete expired token
      await this.prisma.passwordResetToken.delete({
        where: { id: resetToken.id },
      });
      throw new BadRequestException('Reset token has expired');
    }

    // Hash the new password
    const passwordHash = await bcrypt.hash(newPassword, 12);

    // One transaction: new password + tokenVersion bump (kills every access token) + refresh
    // tokens revoked + the reset token consumed.
    const [updatedUser] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash, hasPassword: true, tokenVersion: { increment: 1 } },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: resetToken.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.passwordResetToken.delete({ where: { id: resetToken.id } }),
    ]);
    this.sessionEvents.emitSessionRevoked({ userId: resetToken.userId });

    // Proof of ownership: lift every login lock and counter of this email, for all IPs.
    if (updatedUser?.email) {
      await this.backoff.clearLoginState(normalizeEmail(updatedUser.email));
    }

    return { success: true, message: 'Password has been reset successfully' };
  }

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
        now.getTime() - existing.revokedAt!.getTime() <= this.lostResponseWindowMs &&
        existing.familyExpiresAt > now;
      // Anything else (revoked by logout / reuse detection, too old, family over): strict
      if (!withinWindow) {
        return this.rejectReusedToken(existing.familyId, existing.userId, now);
      }
    }

    const user = await this.prisma.user.findUnique({ where: { id: existing.userId } });
    if (!user || user.accountStatus !== 'ACTIVE') {
      await this.revokeFamily(existing.familyId, now);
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

    await this.deleteExpiredRefreshTokens(user.id, now);

    return {
      // tokenVersion as read under the user-row lock
      token: this.generateAccessToken(
        { id: user.id, tokenVersion: issued.tokenVersion },
        existing.familyId
      ),
      refreshToken: issued.raw,
      expiresIn: this.accessTtlSeconds,
    };
  }

  /**
   * Lost-response retry (see refreshSession): inside the user-row lock, re-validate everything,
   * kill the unused successor and issue a fresh token from the presented token's position.
   * Returns the new raw token (with the tokenVersion read under the lock), or null when the
   * retry is not allowed.
   */
  private async retryAfterLostResponse(
    existing: { id: string; userId: string; familyId: string; familyExpiresAt: Date },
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
    const current = await this.lockUserRow(tx, userId);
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
    existing: { id: string; userId: string; familyId: string; familyExpiresAt: Date },
    now: Date
  ): Promise<string | null> {
    const presented = await tx.refreshToken.findUnique({ where: { id: existing.id } });
    if (
      !presented?.revokedAt ||
      !presented.replacedById ||
      now.getTime() - presented.revokedAt.getTime() > this.lostResponseWindowMs ||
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
    const raw = await this.storeRefreshToken(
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
      await this.lockUserRow(tx, userId);
      const result = await tx.refreshToken.updateMany({
        where: { familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      return result.count;
    });
    if (revoked > 0) {
      // After the commit: a slow Redis must never hold the user-row lock / a DB transaction open.
      await this.tokenBlacklist.revokeFamily(familyId, this.accessTtlSeconds);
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
    existing: { id: string; userId: string; familyId: string; familyExpiresAt: Date },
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

      const raw = await this.storeRefreshToken(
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

  /** `SELECT ... FOR UPDATE` on the user row; serialises session changes per user. */
  private async lockUserRow(
    tx: { $queryRaw: PrismaService['$queryRaw'] },
    userId: string
  ): Promise<{ token_version: number; account_status: string } | undefined> {
    const rows = await tx.$queryRaw<Array<{ token_version: number; account_status: string }>>`
      SELECT "token_version", "account_status"::text AS "account_status"
      FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE`;
    return rows[0];
  }

  /**
   * Get current user
   */
  async getCurrentUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return this.sanitizeUser(user);
  }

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
        await this.lockUserRow(tx, userId);
        for (const familyId of familyIds) {
          await tx.refreshToken.updateMany({
            where: { familyId, userId, revokedAt: null },
            data: { revokedAt: now },
          });
        }
      });
    }
    if (jti) {
      await this.tokenBlacklist.blacklistToken(jti, this.accessTtlSeconds);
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

  // ============================================
  // TOKENS
  // ============================================

  /** New session: fresh family id, access token + refresh token. */
  private async issueSession(user: IssuableUser): Promise<SessionTokens> {
    const familyId = crypto.randomUUID();
    const now = new Date();
    // The family (the whole session chain) ends at an absolute time, however often it rotates.
    const familyExpiresAt = new Date(now.getTime() + this.refreshMaxSeconds * 1000);
    const refreshToken = await this.storeRefreshToken(
      user.id,
      familyId,
      crypto.randomUUID(),
      familyExpiresAt,
      now
    );
    await this.deleteExpiredRefreshTokens(user.id, now);
    return {
      token: this.generateAccessToken(user, familyId),
      refreshToken,
      expiresIn: this.accessTtlSeconds,
    };
  }

  /** Store the hash of a new random refresh token and return the raw value. */
  private async storeRefreshToken(
    userId: string,
    familyId: string,
    id: string,
    familyExpiresAt: Date,
    now: Date,
    db: Pick<PrismaService, 'refreshToken'> = this.prisma
  ): Promise<string> {
    const raw = crypto.randomBytes(32).toString('base64url');
    // Never outlives its family
    const expiresAt = new Date(
      Math.min(now.getTime() + this.refreshTtlSeconds * 1000, familyExpiresAt.getTime())
    );
    await db.refreshToken.create({
      data: {
        id,
        userId,
        familyId,
        familyExpiresAt,
        tokenHash: hashToken(raw),
        expiresAt,
      },
    });
    return raw;
  }

  private async revokeFamily(familyId: string, at: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: at },
    });
  }

  /** Housekeeping: expired rows can never be used again. Never fails the request. */
  private async deleteExpiredRefreshTokens(userId: string, now: Date): Promise<void> {
    try {
      await this.prisma.refreshToken.deleteMany({
        where: { userId, expiresAt: { lt: now } },
      });
    } catch (error) {
      this.logger.warn('Failed to clean up expired refresh tokens', error);
    }
  }

  /**
   * Access JWT with a unique jti (blacklist), the user's tokenVersion (`tv`), the session id
   * (`sid`, used by logout / socket close) and the refresh-token family id (`fid`, checked against
   * the revoked-family set after a reuse detection). Both carry the family id.
   */
  private generateAccessToken(user: IssuableUser, sessionId: string): string {
    const jti = crypto.randomUUID();
    return this.jwtService.sign({
      sub: user.id,
      jti,
      tv: user.tokenVersion ?? 0,
      sid: sessionId,
      fid: sessionId,
    });
  }

  /** Run a mail send without awaiting it; failures are logged, never thrown. */
  private sendInBackground(send: () => Promise<unknown>, label: string): void {
    try {
      Promise.resolve(send()).catch((error) =>
        this.logger.error(`Failed to send ${label}: ${describeMailError(error)}`)
      );
    } catch (error) {
      this.logger.error(`Failed to send ${label}: ${describeMailError(error)}`);
    }
  }

  /**
   * Remove sensitive fields; photoVerified is the derived value (bound to the
   * lead photo) and the internal photoVerifiedPhotoId is not sent to clients.
   */
  private async sanitizeUser(user: any) {
    // the omitted secrets are dropped on purpose
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, tokenVersion, googleSub, appleSub, ...sanitized } = user;
    return withDerivedPhotoVerified(this.prisma, sanitized);
  }

  // ============================================
  // SOCIAL SIGN-IN
  // ============================================

  /**
   * Social Login (Google / Apple)
   *
   * Accounts are matched by the provider's `sub`, never by email alone:
   *  1. known sub            -> sign in
   *  2. unknown sub, email belongs to an account:
   *       - provider email verified AND the account's email already verified -> link the sub
   *       - otherwise -> refuse (409): sign in with the password, then link explicitly
   *  3. unknown sub, unknown email -> create the account; emailVerified is only true when the
   *     provider vouched for the address.
   */
  async socialLogin(dto: SocialLoginDto) {
    const profile = await this.socialVerifier.verify(dto.provider, dto.idToken, dto.displayName);
    // Replay protection: before any database read or write.
    await this.socialReplay.assertFresh(profile, dto.idToken, {
      purpose: SocialPurpose.LOGIN,
      nonce: dto.nonce,
    });

    let user = await this.prisma.user.findUnique({ where: this.subWhere(profile) });
    let isNewUser = false;

    if (user) {
      this.assertAccountActive(user.accountStatus);
      await this.prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
    } else {
      if (!profile.email) {
        throw new BadRequestException(
          'Email is required. Please allow email access in your social account settings.'
        );
      }
      const email = normalizeEmail(profile.email);
      const existing = await this.prisma.user.findUnique({ where: { email } });

      if (existing) {
        user = await this.linkVerifiedEmailAccount(existing, profile);
      } else {
        user = await this.createSocialUser(email, profile);
        isNewUser = true;
        this.logger.log(`New user ${user.id} created via ${profile.provider}`);
      }
    }

    const session = await this.issueSession(user);

    return {
      user: await this.sanitizeUser(user),
      ...session,
      isNewUser,
      provider: dto.provider,
    };
  }

  /**
   * Link a social identity to the signed-in user (the explicit link flow that
   * `socialLogin` points to when it refuses to merge by email).
   */
  async linkSocial(userId: string, dto: SocialLoginDto) {
    const profile = await this.socialVerifier.verify(dto.provider, dto.idToken, dto.displayName);
    // Replay protection: before any database read or write; the nonce must belong to this user.
    await this.socialReplay.assertFresh(profile, dto.idToken, {
      purpose: SocialPurpose.LINK,
      userId,
      nonce: dto.nonce,
    });

    const owner = await this.prisma.user.findUnique({ where: this.subWhere(profile) });
    if (owner && owner.id !== userId) {
      throw new ConflictException(
        'This social account is already linked to another BeSync account'
      );
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    this.assertAccountActive(user.accountStatus);

    const current = profile.provider === SocialProvider.GOOGLE ? user.googleSub : user.appleSub;
    if (current && current !== profile.sub) {
      throw new ConflictException('A different account of this provider is already linked');
    }

    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: this.subData(profile),
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'This social account is already linked to another BeSync account'
        );
      }
      throw error;
    }

    return { success: true, provider: profile.provider };
  }

  private async linkVerifiedEmailAccount(existing: any, profile: SocialProfile) {
    this.assertAccountActive(existing.accountStatus);

    // Never merge by an unverified claim on either side.
    if (!profile.emailVerified || !existing.emailVerified) {
      throw new ConflictException(SOCIAL_LINK_REQUIRED_MESSAGE);
    }

    const current =
      profile.provider === SocialProvider.GOOGLE ? existing.googleSub : existing.appleSub;
    if (current && current !== profile.sub) {
      throw new ConflictException(SOCIAL_LINK_REQUIRED_MESSAGE);
    }

    try {
      return await this.prisma.user.update({
        where: { id: existing.id },
        data: { ...this.subData(profile), lastLoginAt: new Date() },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(SOCIAL_LINK_REQUIRED_MESSAGE);
      }
      throw error;
    }
  }

  private async createSocialUser(email: string, profile: SocialProfile) {
    // No password for social-only accounts: store an unguessable one.
    const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
    try {
      return await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          // The stored hash is unguessable: deletion re-auth must use the social token instead.
          hasPassword: false,
          // Only when the provider vouched for the address; never assumed.
          emailVerified: profile.emailVerified,
          lastLoginAt: new Date(),
          ...this.subData(profile),
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(SOCIAL_LINK_REQUIRED_MESSAGE);
      }
      throw error;
    }
  }

  private subWhere(profile: SocialProfile): { googleSub: string } | { appleSub: string } {
    return profile.provider === SocialProvider.GOOGLE
      ? { googleSub: profile.sub }
      : { appleSub: profile.sub };
  }

  private subData(profile: SocialProfile): { googleSub: string } | { appleSub: string } {
    return this.subWhere(profile);
  }
}
