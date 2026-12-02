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
 * The service is a thin facade: the work lives in the collaborators under `./auth/`
 * (SessionStore, RefreshRotation, AccountTokenFlows, SocialAuth, SessionRevocation), built from the same
 * dependencies so the constructor and public API are unchanged.
 *
 * @module Identity/Auth
 */

import { Injectable, UnauthorizedException, BadRequestException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { TokenBlacklistService } from '../../../common/redis/token-blacklist.service';
import { LoginBackoffService } from '../../../common/redis/login-backoff.service';
import { EmailService, describeMailError } from './email.service';
import { SessionEventsService } from './session-events.service';
import { SocialTokenVerifier } from './social-token-verifier.service';
import { SocialReplayGuard } from './social-replay-guard.service';
import { RegisterDto } from '../dto/register.dto';
import { LoginDto } from '../dto/login.dto';
import { SocialLoginDto } from '../dto/social-login.dto';
import { normalizeEmail } from '../dto/normalize-email';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../../../../prisma/generated/prisma/client';
import { SessionStore } from './auth/session-store';
import { RefreshRotation } from './auth/refresh-rotation';
import { AccountTokenFlows } from './auth/account-token-flows';
import { SocialAuth } from './auth/social-auth';
import { SessionRevocation } from './auth/session-revocation';
import {
  DUMMY_PASSWORD_HASH,
  GENERIC_REGISTER_ERROR,
  SessionTokens,
  UNKNOWN_IP,
  assertAccountActive,
  isUniqueViolation,
  sanitizeUser,
} from './auth/auth.shared';

export type { SessionTokens };

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly store: SessionStore;
  private readonly rotation: RefreshRotation;
  private readonly accountTokens: AccountTokenFlows;
  private readonly social: SocialAuth;
  private readonly revocation: SessionRevocation;

  constructor(
    private readonly prisma: PrismaService,
    jwtService: JwtService,
    private readonly emailService: EmailService,
    tokenBlacklist: TokenBlacklistService,
    config: ConfigService,
    private readonly backoff: LoginBackoffService,
    sessionEvents: SessionEventsService,
    socialVerifier: SocialTokenVerifier,
    socialReplay: SocialReplayGuard
  ) {
    this.store = new SessionStore(prisma, jwtService, config, this.logger);
    this.rotation = new RefreshRotation(
      prisma,
      this.store,
      tokenBlacklist,
      sessionEvents,
      this.logger
    );
    this.accountTokens = new AccountTokenFlows(
      prisma,
      emailService,
      backoff,
      sessionEvents,
      this.logger
    );
    this.social = new SocialAuth(prisma, this.store, socialVerifier, socialReplay, this.logger);
    this.revocation = new SessionRevocation(
      prisma,
      this.store,
      tokenBlacklist,
      sessionEvents,
      this.logger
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
      emailSent = await this.emailService.sendVerificationEmail(user.email, verificationToken);
    } catch (error) {
      this.logger.error(`Failed to send verification email: ${describeMailError(error)}`);
    }

    const session = await this.store.issueSession(user);

    return {
      user: await sanitizeUser(this.prisma, user),
      ...session,
      emailVerificationSent: emailSent,
    };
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
    assertAccountActive(user.accountStatus);

    // Update last login
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const session = await this.store.issueSession(user);

    return {
      user: await sanitizeUser(this.prisma, user),
      ...session,
    };
  }

  /** Generate email verification token */
  generateVerificationToken(userId: string): Promise<string> {
    return this.accountTokens.generateVerificationToken(userId);
  }

  /** Verify email with token */
  verifyEmail(token: string) {
    return this.accountTokens.verifyEmail(token);
  }

  /** Resend verification email (generic answer for every outcome). */
  resendVerificationEmail(rawEmail: string) {
    return this.accountTokens.resendVerificationEmail(rawEmail);
  }

  /** Request password reset - send reset email (generic answer for every address). */
  requestPasswordReset(rawEmail: string) {
    return this.accountTokens.requestPasswordReset(rawEmail);
  }

  /** Reset password with token. Ends every existing session of the user. */
  resetPassword(token: string, newPassword: string) {
    return this.accountTokens.resetPassword(token, newPassword);
  }

  /**
   * Exchange a refresh token for a new access token + a new refresh token, with reuse
   * detection and the lost-response retry (see RefreshRotation).
   */
  refreshSession(rawRefreshToken: string): Promise<SessionTokens> {
    return this.rotation.refreshSession(rawRefreshToken);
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

    return sanitizeUser(this.prisma, user);
  }

  /**
   * Logout: end this session. Revokes its refresh-token family, blacklists the access
   * token's jti and closes the sockets that were authenticated with this session.
   */
  logout(
    userId: string,
    session: { jti?: string; sessionId?: string; refreshToken?: string } = {}
  ) {
    return this.revocation.logout(userId, session);
  }

  /** "Log out everywhere": revoke every session of the user. */
  logoutAll(userId: string) {
    return this.revocation.logoutAll(userId);
  }

  /**
   * Revoke every session of a user (tokenVersion bump + all refresh tokens, sockets closed).
   * Used by logout-all and account deletion, which passes its own writes as `alsoInTransaction`.
   */
  revokeAllSessions(
    userId: string,
    alsoInTransaction: Prisma.PrismaPromise<unknown>[] = []
  ): Promise<void> {
    return this.revocation.revokeAllSessions(userId, alsoInTransaction);
  }

  /** True when the user is ACTIVE and the access token's `tv` claim is the current tokenVersion. */
  isSessionCurrent(userId: string, tokenVersion: unknown): Promise<boolean> {
    return this.revocation.isSessionCurrent(userId, tokenVersion);
  }

  /** Social Login (Google / Apple); accounts are matched by the provider's `sub`. */
  socialLogin(dto: SocialLoginDto) {
    return this.social.socialLogin(dto);
  }

  /** Link a social identity to the signed-in user. */
  linkSocial(userId: string, dto: SocialLoginDto) {
    return this.social.linkSocial(userId, dto);
  }
}
