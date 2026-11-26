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
import { EmailService } from './email.service';
import { SessionEventsService } from './session-events.service';
import { SocialTokenVerifier, SocialProfile } from './social-token-verifier.service';
import { RegisterDto } from '../dto/register.dto';
import { LoginDto } from '../dto/login.dto';
import { SocialLoginDto, SocialProvider } from '../dto/social-login.dto';
import { normalizeEmail } from '../dto/normalize-email';
import { ConfigService } from '@nestjs/config';
import { withDerivedPhotoVerified } from './photo-verification';
import {
  DEFAULT_ACCESS_TTL,
  DEFAULT_REFRESH_TTL,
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

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
    private readonly tokenBlacklist: TokenBlacklistService,
    private readonly config: ConfigService,
    private readonly backoff: LoginBackoffService,
    private readonly sessionEvents: SessionEventsService,
    private readonly socialVerifier: SocialTokenVerifier,
  ) {
    this.accessTtlSeconds = parseDurationSeconds(
      this.config.get<string>('JWT_ACCESS_TTL', DEFAULT_ACCESS_TTL),
    );
    this.refreshTtlSeconds = parseDurationSeconds(
      this.config.get<string>('JWT_REFRESH_TTL', DEFAULT_REFRESH_TTL),
    );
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
      emailSent = await this.emailService.sendVerificationEmail(
        user.email,
        verificationToken,
      );
    } catch (error) {
      this.logger.error('Failed to send verification email', error);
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
  async login(dto: LoginDto) {
    const email = normalizeEmail(dto.email);

    // Per-account lockout first: counts unknown emails too, so it leaks nothing.
    await this.backoff.assertNotLocked('login', email);

    const user = await this.prisma.user.findUnique({ where: { email } });

    // Always run one bcrypt compare, with a dummy hash for unknown emails.
    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!user || !isPasswordValid) {
      await this.backoff.recordFailure('login', email);
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.backoff.reset('login', email);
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

    if (!(await this.backoff.consume('resend', email, MAIL_REQUESTS_PER_HOUR, MAIL_WINDOW_SECONDS))) {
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
      'verification email',
    );

    return generic;
  }

  /**
   * Request password reset - send reset email (generic answer for every address).
   */
  async requestPasswordReset(rawEmail: string) {
    const email = normalizeEmail(rawEmail);
    const generic = { success: true, message: GENERIC_RESET_MESSAGE };

    if (!(await this.backoff.consume('forgot', email, MAIL_REQUESTS_PER_HOUR, MAIL_WINDOW_SECONDS))) {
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
      'password reset email',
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
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: resetToken.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.passwordResetToken.delete({ where: { id: resetToken.id } }),
    ]);
    this.sessionEvents.emitSessionRevoked({ userId: resetToken.userId });

    return { success: true, message: 'Password has been reset successfully' };
  }

  /**
   * Exchange a refresh token for a new access token + a new refresh token.
   * The presented token is revoked. Presenting a token that was already used (or
   * revoked) is treated as theft: the whole family is revoked.
   */
  async refreshSession(rawRefreshToken: string): Promise<SessionTokens> {
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawRefreshToken) },
    });
    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const now = new Date();

    if (existing.revokedAt) {
      await this.revokeFamily(existing.familyId, now);
      this.logger.warn(`Refresh token reuse detected for user ${existing.userId}; family revoked`);
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (existing.expiresAt <= now) {
      throw new UnauthorizedException('Refresh token has expired');
    }

    // Atomic claim: only one concurrent request can win; the loser counts as reuse.
    const newId = crypto.randomUUID();
    const claim = await this.prisma.refreshToken.updateMany({
      where: { id: existing.id, revokedAt: null },
      data: { revokedAt: now, replacedById: newId },
    });
    if (claim.count !== 1) {
      await this.revokeFamily(existing.familyId, now);
      this.logger.warn(`Concurrent refresh token reuse for user ${existing.userId}; family revoked`);
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.prisma.user.findUnique({ where: { id: existing.userId } });
    if (!user || user.accountStatus !== 'ACTIVE') {
      await this.revokeFamily(existing.familyId, now);
      throw new UnauthorizedException('User not found or inactive');
    }

    const refreshToken = await this.storeRefreshToken(user.id, existing.familyId, newId);
    await this.deleteExpiredRefreshTokens(user.id, now);

    return {
      token: this.generateAccessToken(user, existing.familyId),
      refreshToken,
      expiresIn: this.accessTtlSeconds,
    };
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
    session: { jti?: string; sessionId?: string; refreshToken?: string } = {},
  ) {
    const { jti, sessionId, refreshToken } = session;
    const now = new Date();

    if (sessionId) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: sessionId, userId, revokedAt: null },
        data: { revokedAt: now },
      });
    }
    if (refreshToken) {
      const record = await this.prisma.refreshToken.findUnique({
        where: { tokenHash: hashToken(refreshToken) },
      });
      if (record && record.userId === userId) {
        await this.revokeFamily(record.familyId, now);
      }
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
   * Used by logout-all and, later, account deletion.
   */
  async revokeAllSessions(userId: string): Promise<void> {
    await this.prisma.$transaction([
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
    const refreshToken = await this.storeRefreshToken(user.id, familyId, crypto.randomUUID());
    await this.deleteExpiredRefreshTokens(user.id, new Date());
    return {
      token: this.generateAccessToken(user, familyId),
      refreshToken,
      expiresIn: this.accessTtlSeconds,
    };
  }

  /** Store the hash of a new random refresh token and return the raw value. */
  private async storeRefreshToken(userId: string, familyId: string, id: string): Promise<string> {
    const raw = crypto.randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        id,
        userId,
        familyId,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + this.refreshTtlSeconds * 1000),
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
   * Access JWT with a unique jti (blacklist), the user's tokenVersion (`tv`) and the
   * session/family id (`sid`).
   */
  private generateAccessToken(user: IssuableUser, sessionId: string): string {
    const jti = crypto.randomUUID();
    return this.jwtService.sign({
      sub: user.id,
      jti,
      tv: user.tokenVersion ?? 0,
      sid: sessionId,
    });
  }

  /** Run a mail send without awaiting it; failures are logged, never thrown. */
  private sendInBackground(send: () => Promise<unknown>, label: string): void {
    try {
      Promise.resolve(send()).catch((error) =>
        this.logger.error(`Failed to send ${label}`, error),
      );
    } catch (error) {
      this.logger.error(`Failed to send ${label}`, error);
    }
  }

  /**
   * Remove sensitive fields; photoVerified is the derived value (bound to the
   * lead photo) and the internal photoVerifiedPhotoId is not sent to clients.
   */
  private async sanitizeUser(user: any) {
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
          'Email is required. Please allow email access in your social account settings.',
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

    const owner = await this.prisma.user.findUnique({ where: this.subWhere(profile) });
    if (owner && owner.id !== userId) {
      throw new ConflictException('This social account is already linked to another BeSync account');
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
        throw new ConflictException('This social account is already linked to another BeSync account');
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

    const current = profile.provider === SocialProvider.GOOGLE ? existing.googleSub : existing.appleSub;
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
