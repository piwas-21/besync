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

// Token expiration times
const EMAIL_VERIFICATION_EXPIRY_HOURS = 24;
const PASSWORD_RESET_EXPIRY_HOURS = 1;
const RESEND_COOLDOWN_MINUTES = 5;
const JWT_EXPIRES_IN_SECONDS = 7 * 24 * 60 * 60; // 7 days

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
    private readonly tokenBlacklist: TokenBlacklistService,
  ) {}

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
      user: this.sanitizeUser(user),
      token,
      emailVerificationSent: emailSent,
    };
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

    // Update last login
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = this.generateToken(user.id);

    return {
      user: this.sanitizeUser(user),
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
   * Remove sensitive fields from user object
   */
  private sanitizeUser(user: any) {
    const { passwordHash, ...sanitized } = user;
    return sanitized;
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
      user: this.sanitizeUser(user),
      token,
      isNewUser,
      provider: dto.provider,
    };
  }

  /**
   * Verify social provider ID token
   * Returns the user's email and display name from the provider.
   *
   * NOTE: In production, this should use proper SDK verification:
   * - Google: google-auth-library OAuth2Client.verifyIdToken()
   * - Apple: apple-signin-auth.verifyIdToken()
   * Current implementation decodes without cryptographic verification
   * for development. Production deployment MUST add proper verification.
   */
  private async verifySocialToken(
    dto: SocialLoginDto,
  ): Promise<{ email: string; name?: string }> {
    try {
      switch (dto.provider) {
        case SocialProvider.GOOGLE: {
          // Decode the Google ID token (JWT)
          // Production: use google-auth-library to verify signature + audience
          const payload = this.decodeJwtPayload(dto.idToken);
          return {
            email: payload.email,
            name: payload.name || payload.given_name,
          };
        }
        case SocialProvider.APPLE: {
          // Decode the Apple ID token (JWT)
          // Production: use apple-signin-auth to verify signature
          const payload = this.decodeJwtPayload(dto.idToken);
          return {
            email: payload.email,
            name: dto.displayName, // Apple only sends name on first auth
          };
        }
        default:
          throw new BadRequestException(`Unsupported provider: ${dto.provider}`);
      }
    } catch (error) {
      this.logger.error(`Social token verification failed for ${dto.provider}`, error);
      throw new UnauthorizedException('Invalid social login token');
    }
  }

  /**
   * Decode JWT payload without verification (development only)
   * Production: Replace with proper SDK verification per provider
   */
  private decodeJwtPayload(token: string): any {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        throw new Error('Invalid JWT format');
      }
      const payloadPart = parts[1];
      if (!payloadPart) {
        throw new Error('Invalid JWT format: missing payload');
      }
      const payload = Buffer.from(payloadPart, 'base64url').toString('utf-8');
      return JSON.parse(payload);
    } catch {
      throw new BadRequestException('Invalid token format');
    }
  }
}

