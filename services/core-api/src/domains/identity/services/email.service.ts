/**
 * Email Service
 *
 * Handles sending transactional emails (verification, password reset)
 * Uses Nodemailer for SMTP communication
 *
 * Without SMTP_HOST + SMTP_USER no mail is sent: in production-like mode (an unset or unknown
 * NODE_ENV counts as production) the service refuses with a clear error; in development/test it
 * logs a WARN that mail is disabled. An Ethereal throw-away account (which sends REAL mail to the
 * internet, readable by anyone with the link) is opt-in: EMAIL_DEV_TRANSPORT=ethereal in
 * development/test only, ignored in production-like mode.
 * Preview URLs (which contain the links) are only logged outside production.
 *
 * @module Identity/Email
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { asPromise } from '../../../common/async/as-promise';
import { isProductionLike } from '../config/runtime-env';

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export const MAIL_DISABLED_MESSAGE =
  'Mail is disabled: SMTP_HOST and SMTP_USER are not set (see EMAIL_DEV_TRANSPORT in .env.example for an opt-in development inbox; it sends real mail to the internet)';

export const SMTP_NOT_CONFIGURED_MESSAGE =
  'SMTP is not configured (set SMTP_HOST, SMTP_USER and SMTP_PASS): refusing to send email in production';

/** A run of characters that can belong to an address; one linear pass, no backtracking. */
const MAIL_TOKEN_PATTERN = /[^\s<>"',;:()[\]]+/g;

/** Replaces every token that has an `@` with text on both sides. */
function maskAddresses(text: string): string {
  return text.replace(MAIL_TOKEN_PATTERN, (token) => {
    const at = token.indexOf('@', 1);
    return at > 0 && at < token.length - 1 ? '[address]' : token;
  });
}

/**
 * Loggable description of a mail transport error. SMTP errors often quote the recipient
 * ("550 5.1.1 <person@example.com> does not exist"), so only the error code / response code and
 * a message with every address removed are logged, never the raw error object (whose fields
 * `address`, `command`, `response` can hold the recipient).
 */
export function describeMailError(error: unknown): string {
  const err = error as { code?: unknown; responseCode?: unknown; message?: unknown } | null;
  const parts: string[] = [];
  if (typeof err?.code === 'string') parts.push(err.code);
  if (typeof err?.responseCode === 'number') parts.push(String(err.responseCode));
  const message = typeof err?.message === 'string' ? err.message : '';
  if (message) {
    parts.push(maskAddresses(message).slice(0, 200));
  }
  return parts.length > 0 ? parts.join(' ') : 'unknown error';
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly production = isProductionLike(process.env.NODE_ENV);
  private transporterPromise: Promise<nodemailer.Transporter | null> | null = null;

  constructor(private readonly configService: ConfigService) {
    if (this.production && !this.hasSmtpConfig()) {
      this.logger.error(SMTP_NOT_CONFIGURED_MESSAGE);
    } else if (!this.hasSmtpConfig() && !this.etherealEnabled()) {
      this.logger.warn(MAIL_DISABLED_MESSAGE);
    }
  }

  /** Ethereal is opt-in (EMAIL_DEV_TRANSPORT=ethereal) and never available in production-like mode. */
  private etherealEnabled(): boolean {
    return (
      !this.production &&
      this.configService.get<string>('EMAIL_DEV_TRANSPORT')?.trim().toLowerCase() === 'ethereal'
    );
  }

  private hasSmtpConfig(): boolean {
    return Boolean(
      this.configService.get<string>('SMTP_HOST') && this.configService.get<string>('SMTP_USER')
    );
  }

  /**
   * Resolve the transporter once. Returns null when email must not be sent
   * (no SMTP and Ethereal not opted in, or Ethereal could not be created).
   */
  private getTransporter(): Promise<nodemailer.Transporter | null> {
    this.transporterPromise ??= asPromise(() => this.createTransporter());
    return this.transporterPromise;
  }

  private createTransporter():
    nodemailer.Transporter | null | Promise<nodemailer.Transporter | null> {
    if (this.hasSmtpConfig()) {
      const port = Number(this.configService.get<string>('SMTP_PORT', '587'));
      return nodemailer.createTransport({
        host: this.configService.get<string>('SMTP_HOST'),
        port,
        secure: port === 465,
        auth: {
          user: this.configService.get<string>('SMTP_USER'),
          pass: this.configService.get<string>('SMTP_PASS'),
        },
      });
    }

    if (!this.etherealEnabled()) {
      return null;
    }

    this.logger.warn(
      'SMTP not configured. Using Ethereal (EMAIL_DEV_TRANSPORT=ethereal): mail goes to the internet.'
    );
    return this.createEtherealTransporter();
  }

  /**
   * Create Ethereal test account (development / test only)
   */
  private async createEtherealTransporter(): Promise<nodemailer.Transporter | null> {
    try {
      const testAccount = await nodemailer.createTestAccount();
      this.logger.log(`Ethereal test account: ${testAccount.user}`);
      return nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        requireTLS: true, // STARTTLS on 587; never fall back to plaintext
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
    } catch (error) {
      this.logger.error(`Failed to create Ethereal account: ${describeMailError(error)}`);
      return null;
    }
  }

  /**
   * Send an email. Returns false (never throws) when it could not be sent.
   */
  async sendEmail(options: EmailOptions): Promise<boolean> {
    try {
      const transporter = await this.getTransporter();
      if (!transporter) {
        if (this.production) {
          this.logger.error(SMTP_NOT_CONFIGURED_MESSAGE);
        } else if (this.etherealEnabled()) {
          this.logger.error('No email transport available');
        } else {
          this.logger.warn(`Email not sent. ${MAIL_DISABLED_MESSAGE}`);
        }
        return false;
      }

      const from = this.configService.get<string>('EMAIL_FROM', 'noreply@besync.app');

      const info = await transporter.sendMail({
        from,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });

      this.logger.log(`Email sent: ${info.messageId}`);

      // Ethereal preview URLs embed the full message (verification / reset links):
      // development and test only.
      if (!this.production) {
        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
          this.logger.log(`Preview URL: ${previewUrl}`);
        }
      }

      return true;
    } catch (error) {
      this.logger.error(`Failed to send email: ${describeMailError(error)}`);
      return false;
    }
  }

  /**
   * Send email verification link
   */
  sendVerificationEmail(email: string, token: string): Promise<boolean> {
    const verificationUrl = this.configService.get<string>(
      'EMAIL_VERIFICATION_URL',
      'http://localhost:3000/verify-email'
    );
    const url = `${verificationUrl}?token=${token}`;

    return this.sendEmail({
      to: email,
      subject: 'Verify your BeSync email',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h1 style="color: #8b5cf6;">Welcome to BeSync!</h1>
          <p>Thank you for joining BeSync. Please verify your email address by clicking the button below:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${url}" 
               style="background: linear-gradient(135deg, #0ea5e9, #8b5cf6); 
                      color: white; 
                      padding: 12px 24px; 
                      text-decoration: none; 
                      border-radius: 8px;
                      font-weight: bold;">
              Verify Email
            </a>
          </div>
          <p style="color: #666; font-size: 14px;">
            This link will expire in 24 hours. If you didn't create an account, please ignore this email.
          </p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="color: #999; font-size: 12px;">BeSync - Don't just match. Be Sync.</p>
        </div>
      `,
      text: `Welcome to BeSync! Verify your email by visiting: ${url}`,
    });
  }

  /**
   * Send password reset link
   */
  sendPasswordResetEmail(email: string, token: string): Promise<boolean> {
    const resetUrl = this.configService.get<string>(
      'PASSWORD_RESET_URL',
      'http://localhost:3000/reset-password'
    );
    const url = `${resetUrl}?token=${token}`;

    return this.sendEmail({
      to: email,
      subject: 'Reset your BeSync password',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h1 style="color: #8b5cf6;">Password Reset Request</h1>
          <p>You requested to reset your password. Click the button below to proceed:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${url}" 
               style="background: linear-gradient(135deg, #0ea5e9, #8b5cf6); 
                      color: white; 
                      padding: 12px 24px; 
                      text-decoration: none; 
                      border-radius: 8px;
                      font-weight: bold;">
              Reset Password
            </a>
          </div>
          <p style="color: #666; font-size: 14px;">
            This link will expire in 1 hour. If you didn't request this, please ignore this email.
          </p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="color: #999; font-size: 12px;">BeSync - Don't just match. Be Sync.</p>
        </div>
      `,
      text: `Reset your password by visiting: ${url}`,
    });
  }
}
