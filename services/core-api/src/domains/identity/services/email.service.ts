/**
 * Email Service
 *
 * Handles sending transactional emails (verification, password reset)
 * Uses Nodemailer for SMTP communication
 *
 * @module Identity/Email
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter!: nodemailer.Transporter;

  constructor(private readonly configService: ConfigService) {
    this.initializeTransporter();
  }

  /**
   * Initialize Nodemailer transporter
   */
  private initializeTransporter() {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = this.configService.get<number>('SMTP_PORT', 587);
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');

    // If no SMTP config, use Ethereal for development
    if (!host || !user) {
      this.logger.warn('SMTP not configured. Using Ethereal for development.');
      this.createEtherealTransporter();
      return;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
  }

  /**
   * Create Ethereal test account for development
   */
  private async createEtherealTransporter() {
    try {
      const testAccount = await nodemailer.createTestAccount();
      this.transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
      this.logger.log(`Ethereal test account: ${testAccount.user}`);
    } catch (error) {
      this.logger.error('Failed to create Ethereal account', error);
    }
  }

  /**
   * Send an email
   */
  async sendEmail(options: EmailOptions): Promise<boolean> {
    try {
      const from = this.configService.get<string>(
        'EMAIL_FROM',
        'noreply@besync.app',
      );

      const info = await this.transporter.sendMail({
        from,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });

      this.logger.log(`Email sent: ${info.messageId}`);

      // Log Ethereal preview URL in development
      if (info.messageId && info.envelope) {
        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
          this.logger.log(`Preview URL: ${previewUrl}`);
        }
      }

      return true;
    } catch (error) {
      this.logger.error('Failed to send email', error);
      return false;
    }
  }

  /**
   * Send email verification link
   */
  async sendVerificationEmail(email: string, token: string): Promise<boolean> {
    const verificationUrl = this.configService.get<string>(
      'EMAIL_VERIFICATION_URL',
      'http://localhost:3000/verify-email',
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
  async sendPasswordResetEmail(email: string, token: string): Promise<boolean> {
    const resetUrl = this.configService.get<string>(
      'PASSWORD_RESET_URL',
      'http://localhost:3000/reset-password',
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
