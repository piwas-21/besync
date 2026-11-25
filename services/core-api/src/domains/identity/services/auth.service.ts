/**
 * Authentication Service
 *
 * Handles user registration, login, token management, and email verification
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
import { EmailService } from './email.service';
import { RegisterDto } from '../dto/register.dto';
import { LoginDto } from '../dto/login.dto';
import { SocialLoginDto, SocialProvider } from '../dto/social-login.dto';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import * as appleSignin from 'apple-signin-auth';
import { withDerivedPhotoVerified } from './photo-verification';

// Token expiration times
const EMAIL_VERIFICATION_EXPIRY_HOURS = 24;
const PASSWORD_RESET_EXPIRY_HOURS = 1;
const RESEND_COOLDOWN_MINUTES = 5;
const JWT_EXPIRES_IN_SECONDS = 7 * 24 * 60 * 60; // 7 days

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly googleClient: OAuth2Client;
  private readonly googleClientId: string;
  private readonly appleClientId: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
    private readonly tokenBlacklist: TokenBlacklistService,
    private readonly config: ConfigService,
  ) {
    this.googleClientId = this.config.get<string>('GOOGLE_CLIENT_ID', '');
    this.appleClientId = this.config.get<string>('APPLE_CLIENT_ID', '');
    this.googleClient = new OAuth2Client(this.googleClientId);
  }

  /**
   * Register a new user
   */
  async register(dto: RegisterDto) {
    // Check if email already exists
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(dto.password, 12);

    // Create user
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        phoneNumber: dto.phoneNumber,
      },
    });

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

    // Generate JWT tokens
    const token = this.generateToken(user.id);

    return {
      user: await this.sanitizeUser(user),
      token,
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
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    this.assertAccountActive(user.accountStatus);

    // Update last login
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = this.generateToken(user.id);

    return {
      user: await this.sanitizeUser(user),
      token,
    };
  }

  /**
   * Generate email verification token
   */
  async generateVerificationToken(userId: string): Promise<string> {
    // Generate a random token
    const rawToken = crypto.randomBytes(32).toString('hex');

    // Hash the token for storage (we store the hash, send the raw token)
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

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
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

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
   * Resend verification email
   */
  async resendVerificationEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    // Don't reveal if user exists (security)
    if (!user) {
      return { success: true, message: 'If the email exists, a verification link has been sent' };
    }

    // Check if already verified
    if (user.emailVerified) {
      throw new BadRequestException('Email is already verified');
    }

    // Check for rate limiting (last token creation time)
    const existingToken = await this.prisma.emailVerificationToken.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });

    if (existingToken) {
      const cooldownTime = new Date();
      cooldownTime.setMinutes(cooldownTime.getMinutes() - RESEND_COOLDOWN_MINUTES);

      if (existingToken.createdAt > cooldownTime) {
        throw new BadRequestException(
          `Please wait ${RESEND_COOLDOWN_MINUTES} minutes before requesting another verification email`,
        );
      }
    }

    // Generate and send new verification token
    const verificationToken = await this.generateVerificationToken(user.id);
    await this.emailService.sendVerificationEmail(user.email, verificationToken);

    return { success: true, message: 'If the email exists, a verification link has been sent' };
  }

  /**
   * Request password reset - send reset email
   */
  async requestPasswordReset(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    // Don't reveal if user exists (security)
    if (!user) {
      return { success: true, message: 'If the email exists, a password reset link has been sent' };
    }

    // Generate reset token
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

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

    // Send password reset email
    await this.emailService.sendPasswordResetEmail(user.email, rawToken);

    return { success: true, message: 'If the email exists, a password reset link has been sent' };
  }

  /**
   * Reset password with token
   */
  async resetPassword(token: string, newPassword: string) {
    // Hash the provided token to compare with stored hash
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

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

    // Update user's password
    await this.prisma.user.update({
      where: { id: resetToken.userId },
      data: { passwordHash },
    });

    // Delete the used token
    await this.prisma.passwordResetToken.delete({
      where: { id: resetToken.id },
    });

    return { success: true, message: 'Password has been reset successfully' };
  }

  /**
   * Refresh access token
   */
  async refreshToken(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    this.assertAccountActive(user.accountStatus);

    const token = this.generateToken(user.id);

    return { token };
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
   * Logout user (invalidate token by adding to blacklist)
   */
  async logout(userId: string, jti?: string) {
    if (jti) {
      // Blacklist the token for the remaining validity period
      await this.tokenBlacklist.blacklistToken(jti, JWT_EXPIRES_IN_SECONDS);
      this.logger.log(`Token ${jti} blacklisted for user ${userId}`);
    }
    return { success: true, message: 'Logged out successfully' };
  }

  /**
   * Generate JWT token with unique jti for blacklist tracking
   */
  private generateToken(userId: string): string {
    const jti = crypto.randomUUID();
    return this.jwtService.sign({ sub: userId, jti });
  }

  /**
   * Remove sensitive fields; photoVerified is the derived value (bound to the
   * lead photo) and the internal photoVerifiedPhotoId is not sent to clients.
   */
  private async sanitizeUser(user: any) {
    const { passwordHash, ...sanitized } = user;
    return withDerivedPhotoVerified(this.prisma, sanitized);
  }

  /**
   * Social Login (Google / Apple)
   * Find-or-create pattern: verifies the provider's ID token,
   * extracts email, then either logs in existing user or creates new account.
   *
   * Quality Gate: 5/5 competitors support social login.
   * Enhancement: No social graph access requested — privacy-first.
   */
  async socialLogin(dto: SocialLoginDto) {
    // Verify the token and extract user info from the provider
    const socialProfile = await this.verifySocialToken(dto);

    if (!socialProfile.email) {
      throw new BadRequestException(
        'Email is required. Please allow email access in your social account settings.',
      );
    }

    // Find existing user by email
    let user = await this.prisma.user.findUnique({
      where: { email: socialProfile.email },
    });

    let isNewUser = false;

    if (!user) {
      // Create new user (no password — social-only auth)
      // Generate a random password hash (user can set password later if they want email login)
      const randomPassword = crypto.randomBytes(32).toString('hex');
      const passwordHash = await bcrypt.hash(randomPassword, 12);

      user = await this.prisma.user.create({
        data: {
          email: socialProfile.email,
          passwordHash,
          emailVerified: true, // Social providers verify email
          lastLoginAt: new Date(),
        },
      });
      isNewUser = true;
      this.logger.log(`New user created via ${dto.provider}: ${socialProfile.email}`);
    } else {
      this.assertAccountActive(user.accountStatus);

      // Update last login
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          emailVerified: true, // Trust social provider email verification
        },
      });
    }

    const token = this.generateToken(user.id);

    return {
      user: await this.sanitizeUser(user),
      token,
      isNewUser,
      provider: dto.provider,
    };
  }

  /**
   * Verify social provider ID token with cryptographic signature verification.
   *
   * Google: Uses google-auth-library OAuth2Client.verifyIdToken()
   *         Verifies RS256 signature against Google's JWKS + audience check.
   * Apple:  Uses apple-signin-auth verifyIdToken()
   *         Verifies signature against Apple's JWKS + audience check.
   *
   * PR-4: Upgraded from insecure base64 decode to production-grade SDK verification.
   */
  private async verifySocialToken(
    dto: SocialLoginDto,
  ): Promise<{ email: string; name?: string }> {
    try {
      switch (dto.provider) {
        case SocialProvider.GOOGLE:
          return await this.verifyGoogleToken(dto.idToken);
        case SocialProvider.APPLE:
          return await this.verifyAppleToken(dto.idToken, dto.displayName);
        default:
          throw new BadRequestException(`Unsupported provider: ${dto.provider}`);
      }
    } catch (error) {
      // Re-throw NestJS HTTP exceptions as-is
      if (
        error instanceof BadRequestException ||
        error instanceof UnauthorizedException
      ) {
        throw error;
      }
      this.logger.error(
        `Social token verification failed for ${dto.provider}`,
        error,
      );
      throw new UnauthorizedException('Invalid social login token');
    }
  }

  /**
   * Verify Google ID token using google-auth-library.
   * Validates RS256 signature, audience (client ID), issuer, and expiry.
   */
  private async verifyGoogleToken(
    idToken: string,
  ): Promise<{ email: string; name?: string }> {
    if (!this.googleClientId) {
      throw new BadRequestException(
        'Google authentication is not configured. Set GOOGLE_CLIENT_ID in .env',
      );
    }

    const ticket = await this.googleClient.verifyIdToken({
      idToken,
      audience: this.googleClientId,
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.email) {
      throw new UnauthorizedException(
        'Google token does not contain an email address',
      );
    }

    return {
      email: payload.email,
      name: payload.name || payload.given_name,
    };
  }

  /**
   * Verify Apple ID token using apple-signin-auth.
   * Validates signature against Apple's JWKS, audience, and issuer.
   */
  private async verifyAppleToken(
    idToken: string,
    displayName?: string,
  ): Promise<{ email: string; name?: string }> {
    if (!this.appleClientId) {
      throw new BadRequestException(
        'Apple authentication is not configured. Set APPLE_CLIENT_ID in .env',
      );
    }

    const payload = await appleSignin.verifyIdToken(idToken, {
      audience: this.appleClientId,
      ignoreExpiration: false,
    });

    if (!payload.email) {
      throw new UnauthorizedException(
        'Apple token does not contain an email address',
      );
    }

    return {
      email: payload.email,
      name: displayName, // Apple only sends name on first auth
    };
  }
}

