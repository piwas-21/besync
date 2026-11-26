/**
 * Phone Verification Service
 *
 * Handles phone verification using MessageBird Verify API.
 * Supports WhatsApp + SMS hybrid approach per ADR-003.
 *
 * @module PhoneService
 */

import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';

// MessageBird SDK - handle both ESM and CJS exports
// eslint-disable-next-line @typescript-eslint/no-require-imports
const messagebirdModule = require('messagebird');
const initMessageBird = messagebirdModule.default || messagebirdModule;

/**
 * A send failure where the provider explicitly refused (an error response with
 * details, or HTTP 503) so no code was accepted for delivery. Anything else
 * (timeouts, resets, unknown errors) is ambiguous: the code may have been sent.
 */
export class DefiniteSendFailure extends Error {}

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

/** How long an OTP stays bound to its user (MessageBird timeout is 300s). */
const PENDING_TTL_MS = 6 * 60 * 1000;
/** Wrong codes allowed per verification before it must be requested again. */
const MAX_VERIFY_ATTEMPTS = 5;

interface PendingVerification {
  userId: string;
  phoneNumber: string;
  expiresAt: number;
  attempts: number;
}

@Injectable()
export class PhoneService {
  private readonly logger = new Logger(PhoneService.name);
  private readonly client: any;
  /**
   * verificationId -> who asked for it and for which number. In memory (single
   * instance, like the rest of the verification flow): a restart only means the
   * user has to request a new code.
   */
  private readonly pending = new Map<string, PendingVerification>();

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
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

      this.client.verify.create(params, (err: any, response: any) => {
        if (err) {
          this.logger.error(`Failed to send verification: ${err.message}`);
          const explicit =
            (Array.isArray(err.errors) && err.errors.length > 0) || err.statusCode === 503;
          reject(
            explicit
              ? new DefiniteSendFailure('Failed to send verification code')
              : new Error('Failed to send verification code'),
          );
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

  // ------------------------------------------------------------------
  // Logged-in user flow: an OTP belongs to the user who asked for it
  // ------------------------------------------------------------------

  /**
   * Send a code on behalf of a user and remember who asked for it, so only
   * that user can confirm it.
   */
  async requestOtp(
    userId: string,
    phoneNumber: string,
    channel: VerificationChannel = 'sms',
  ): Promise<SendOtpResult> {
    this.assertConfigured();

    let result: SendOtpResult;
    try {
      result = await this.sendVerificationCode(phoneNumber, channel);
    } catch (error) {
      if (error instanceof DefiniteSendFailure) {
        throw new ServiceUnavailableException(
          'Could not send the verification code. Try again later.',
        );
      }
      // Timeout / unknown: the provider may still have sent a code. 502 (not 503)
      // so neither the user nor the number quota is refunded.
      throw new BadGatewayException(
        'The verification code may not have been delivered. Wait a moment before requesting another.',
      );
    }

    this.pruneExpired();
    this.pending.set(result.id, {
      userId,
      phoneNumber,
      expiresAt: Date.now() + PENDING_TTL_MS,
      attempts: 0,
    });
    return result;
  }

  /**
   * Check the code for the logged-in user. On success the user's
   * phoneVerified flag and phoneNumber are saved. A number that already
   * belongs to another account is refused (409).
   */
  async confirmOtp(
    userId: string,
    verificationId: string,
    code: string,
  ): Promise<VerifyCodeResult> {
    this.assertConfigured();
    const entry = this.getPendingFor(userId, verificationId);
    if (!entry) {
      throw new BadRequestException('Verification not found or expired. Request a new code.');
    }

    // Reserve the attempt NOW, before any await. Parallel guesses all run
    // this synchronous block one after the other, so at most MAX_VERIFY_ATTEMPTS
    // of them can ever reach MessageBird or the database.
    const attempts = entry.attempts + 1;
    if (attempts > MAX_VERIFY_ATTEMPTS) {
      this.pending.delete(verificationId);
      throw new BadRequestException('Too many attempts. Request a new code.');
    }
    this.pending.set(verificationId, { ...entry, attempts });

    // Before the code is consumed, so a taken number does not burn the OTP.
    await this.assertNumberAvailable(userId, entry.phoneNumber);

    const result = await this.verifyCode(verificationId, code);
    if (!result.success) {
      // The attempt was already counted. Nothing is written back after the
      // awaits: a late write could re-add an entry a success already removed.
      if (attempts === MAX_VERIFY_ATTEMPTS) {
        this.pending.delete(verificationId);
      }
      return result;
    }

    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { phoneVerified: true, phoneNumber: entry.phoneNumber },
      });
    } catch (error: unknown) {
      // Unique phone_number: someone else verified it between the check and now
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('This phone number is already in use');
      }
      throw error;
    }

    this.pending.delete(verificationId);
    this.logger.log(`Phone verified for user ${userId}`);
    return result;
  }

  /** Status of a verification the user started; unknown or foreign ids are a 404. */
  async getVerificationStatusFor(userId: string, verificationId: string): Promise<VerificationStatus> {
    this.assertConfigured();
    if (!this.getPendingFor(userId, verificationId)) {
      throw new NotFoundException('Verification not found');
    }
    try {
      return await this.getVerificationStatus(verificationId);
    } catch {
      throw new NotFoundException('Verification not found');
    }
  }

  private getPendingFor(userId: string, verificationId: string): PendingVerification | undefined {
    const entry = this.pending.get(verificationId);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.pending.delete(verificationId);
      return undefined;
    }
    // Same answer for "not yours" and "does not exist"
    return entry.userId === userId ? entry : undefined;
  }

  private async assertNumberAvailable(userId: string, phoneNumber: string): Promise<void> {
    const owner = await this.prisma.user.findFirst({
      where: { phoneNumber, id: { not: userId } },
      select: { id: true },
    });
    if (owner) {
      throw new ConflictException('This phone number is already in use');
    }
  }

  private assertConfigured(): void {
    if (!this.client) {
      throw new ServiceUnavailableException('Phone verification is not available');
    }
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [id, entry] of this.pending) {
      if (entry.expiresAt <= now) this.pending.delete(id);
    }
  }

  /**
   * Mask phone number for logging (privacy)
   */
  private maskPhone(phone: string): string {
    if (phone.length <= 4) return '****';
    return phone.slice(0, -4).replace(/\d/g, '*') + phone.slice(-4);
  }
}
