/**
 * Email-verification and password-reset flows (token creation, verification, generic answers).
 * Plain collaborator of AuthService (not a Nest provider), built from the same dependencies.
 *
 * @module Identity/Auth
 */

import { BadRequestException, Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { LoginBackoffService } from '../../../../common/redis/login-backoff.service';
import { EmailService, describeMailError } from '../email.service';
import { SessionEventsService } from '../session-events.service';
import { normalizeEmail } from '../../dto/normalize-email';
import {
  EMAIL_VERIFICATION_EXPIRY_HOURS,
  GENERIC_RESET_MESSAGE,
  GENERIC_VERIFICATION_MESSAGE,
  MAIL_REQUESTS_PER_HOUR,
  MAIL_WINDOW_SECONDS,
  PASSWORD_RESET_EXPIRY_HOURS,
  RESEND_COOLDOWN_MINUTES,
  hashToken,
} from './auth.shared';

export class AccountTokenFlows {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly backoff: LoginBackoffService,
    private readonly sessionEvents: SessionEventsService,
    private readonly logger: Logger
  ) {}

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
    await this.resendVerificationIfAllowed(normalizeEmail(rawEmail));
    return { success: true, message: GENERIC_VERIFICATION_MESSAGE };
  }

  /** Sends a new verification mail when the address is eligible; does nothing otherwise. */
  private async resendVerificationIfAllowed(email: string): Promise<void> {
    if (
      !(await this.backoff.consume('resend', email, MAIL_REQUESTS_PER_HOUR, MAIL_WINDOW_SECONDS))
    ) {
      return;
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerified) {
      return;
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
        return;
      }
    }

    const verificationToken = await this.generateVerificationToken(user.id);
    this.sendInBackground(
      () => this.emailService.sendVerificationEmail(user.email, verificationToken),
      'verification email'
    );
  }

  /**
   * Request password reset - send reset email (generic answer for every address).
   */
  async requestPasswordReset(rawEmail: string) {
    await this.sendResetIfAllowed(normalizeEmail(rawEmail));
    return { success: true, message: GENERIC_RESET_MESSAGE };
  }

  /** Stores a reset token and mails it when the address is known and under its cap. */
  private async sendResetIfAllowed(email: string): Promise<void> {
    if (
      !(await this.backoff.consume('forgot', email, MAIL_REQUESTS_PER_HOUR, MAIL_WINDOW_SECONDS))
    ) {
      return;
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      return;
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
   * Run a mail send without awaiting it; failures are logged, never thrown. `send` starts on the
   * next microtask, so a synchronous throw becomes a rejection and is logged like one.
   */
  private sendInBackground(send: () => Promise<unknown>, label: string): void {
    void Promise.resolve()
      .then(send)
      .catch((error: unknown) =>
        this.logger.error(`Failed to send ${label}: ${describeMailError(error)}`)
      );
  }
}
