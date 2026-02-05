/**
 * Phone Verification Service
 *
 * Handles phone verification using MessageBird Verify API.
 * Supports WhatsApp + SMS hybrid approach per ADR-003.
 *
 * @module PhoneService
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// MessageBird SDK - handle both ESM and CJS exports
// eslint-disable-next-line @typescript-eslint/no-require-imports
const messagebirdModule = require('messagebird');
const initMessageBird = messagebirdModule.default || messagebirdModule;

export type VerificationChannel = 'sms' | 'whatsapp';

export interface SendOtpResult {
  id: string;
  status: string;
  channel: VerificationChannel;
}

export interface VerifyCodeResult {
  success: boolean;
  status: string;
  error?: string;
}

export interface VerificationStatus {
  id: string;
  status: string;
}

@Injectable()
export class PhoneService {
  private readonly logger = new Logger(PhoneService.name);
  private readonly client: any;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('MESSAGEBIRD_API_KEY');
    if (!apiKey) {
      this.logger.warn('MESSAGEBIRD_API_KEY not configured - phone verification disabled');
      this.client = null;
    } else {
      this.client = initMessageBird(apiKey);
    }
  }

  /**
   * Send verification code to phone number
   *
   * @param phoneNumber - E.164 format phone number (e.g., +31612345678)
   * @param channel - 'sms' or 'whatsapp' (default: 'sms')
   * @returns Promise<SendOtpResult>
   */
  async sendVerificationCode(
    phoneNumber: string,
    channel: VerificationChannel = 'sms',
  ): Promise<SendOtpResult> {
    return new Promise((resolve, reject) => {
      const params = {
        recipient: phoneNumber,
        originator: 'BeSync',
        timeout: 300, // 5 minutes
        // Note: MessageBird uses 'template' param for WhatsApp in Conversations API
        // For Verify API, it auto-selects channel based on availability
      };

      this.logger.log(`Sending ${channel} verification to ${this.maskPhone(phoneNumber)}`);

      this.client.verify.create(params, (err: Error | null, response: any) => {
        if (err) {
          this.logger.error(`Failed to send verification: ${err.message}`);
          reject(new Error('Failed to send verification code'));
          return;
        }

        this.logger.log(`Verification sent: ${response.id}`);
        resolve({
          id: response.id,
          status: response.status,
          channel,
        });
      });
    });
  }

  /**
   * Verify the code submitted by user
   *
   * @param verificationId - ID from sendVerificationCode response
   * @param code - 6-digit code entered by user
   * @returns Promise<VerifyCodeResult>
   */
  async verifyCode(verificationId: string, code: string): Promise<VerifyCodeResult> {
    return new Promise((resolve) => {
      this.client.verify.verify(verificationId, code, (err: any, response: any) => {
        if (err) {
          const errorCode = err.errors?.[0]?.code;
          const errorDesc = err.errors?.[0]?.description || 'Unknown error';

          this.logger.warn(`Verification failed: ${errorDesc}`);

          if (errorCode === 10) {
            resolve({
              success: false,
              status: 'failed',
              error: 'Invalid verification code',
            });
          } else if (errorCode === 20) {
            resolve({
              success: false,
              status: 'expired',
              error: 'Verification code expired',
            });
          } else {
            resolve({
              success: false,
              status: 'failed',
              error: errorDesc,
            });
          }
          return;
        }

        this.logger.log(`Verification successful: ${verificationId}`);
        resolve({
          success: true,
          status: response.status,
        });
      });
    });
  }

  /**
   * Get verification status
   *
   * @param verificationId - ID from sendVerificationCode response
   * @returns Promise<VerificationStatus>
   */
  async getVerificationStatus(verificationId: string): Promise<VerificationStatus> {
    return new Promise((resolve, reject) => {
      this.client.verify.read(verificationId, (err: any, response: any) => {
        if (err) {
          this.logger.error(`Failed to get status: ${err.errors?.[0]?.description}`);
          reject(new Error('Verification not found'));
          return;
        }

        resolve({
          id: response.id,
          status: response.status,
        });
      });
    });
  }

  /**
   * Mask phone number for logging (privacy)
   */
  private maskPhone(phone: string): string {
    if (phone.length <= 4) return '****';
    return phone.slice(0, -4).replace(/\d/g, '*') + phone.slice(-4);
  }
}
