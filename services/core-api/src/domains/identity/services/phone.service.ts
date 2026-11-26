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
import { RecordStoreService } from '../../../common/redis/record-store.service';

// MessageBird SDK - handle both ESM and CJS exports
import messagebirdModule = require('messagebird');

/** Error object the SDK passes to its callbacks. */
interface MessageBirdError {
  message?: string;
  statusCode?: number;
  errors?: { code?: number; description?: string }[];
}
type MessageBirdCallback = (
  err: MessageBirdError | null,
  response: { id: string; status: string }
) => void;
/** The part of the SDK client this service uses (Verify API). */
interface MessageBirdClient {
  verify: {
    create(params: Record<string, unknown>, callback: MessageBirdCallback): void;
    verify(id: string, token: string, callback: MessageBirdCallback): void;
    read(id: string, callback: MessageBirdCallback): void;
  };
}
type MessageBirdFactory = (apiKey: string) => MessageBirdClient;
const messagebirdExports = messagebirdModule as unknown as MessageBirdFactory & {
  default?: MessageBirdFactory;
};
const initMessageBird: MessageBirdFactory = messagebirdExports.default || messagebirdExports;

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

/**
 * Store key of a pending verification (verificationId -> who asked for it and for which number):
 * a hash { userId, phoneNumber, attempts } with a TTL, kept in Redis so any instance can confirm a
 * code another instance sent (in-process fallback without Redis). The attempt counter is reserved
 * atomically in the store, so the cap holds across instances too.
 */
const pendingKey = (verificationId: string) => `phone:otp:${verificationId}`;

@Injectable()
export class PhoneService {
  private readonly logger = new Logger(PhoneService.name);
  private readonly client: MessageBirdClient | null;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly records: RecordStoreService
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
    channel: VerificationChannel = 'sms'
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

      this.client!.verify.create(params, (err, response) => {
        if (err) {
          this.logger.error(`Failed to send verification: ${err.message}`);
          const explicit =
            (Array.isArray(err.errors) && err.errors.length > 0) || err.statusCode === 503;
          reject(
            explicit
              ? new DefiniteSendFailure('Failed to send verification code')
              : new Error('Failed to send verification code')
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
      this.client!.verify.verify(verificationId, code, (err, response) => {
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
      this.client!.verify.read(verificationId, (err, response) => {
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
    channel: VerificationChannel = 'sms'
  ): Promise<SendOtpResult> {
    this.assertConfigured();

    let result: SendOtpResult;
    try {
      result = await this.sendVerificationCode(phoneNumber, channel);
    } catch (error) {
      if (error instanceof DefiniteSendFailure) {
        throw new ServiceUnavailableException(
          'Could not send the verification code. Try again later.'
        );
      }
      // Timeout / unknown: the provider may still have sent a code. 502 (not 503)
      // so neither the user nor the number quota is refunded.
      throw new BadGatewayException(
        'The verification code may not have been delivered. Wait a moment before requesting another.'
      );
    }

    await this.records.create(
      pendingKey(result.id),
      { userId, phoneNumber, attempts: '0' },
      PENDING_TTL_MS
    );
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
    code: string
  ): Promise<VerifyCodeResult> {
    this.assertConfigured();

    // Reserve the attempt NOW, before anything else, in ONE atomic step in the store:
    // "is it yours, is there an attempt left, count it". Parallel guesses (on any
    // number of instances) are serialised there, so at most MAX_VERIFY_ATTEMPTS of
    // them can ever reach MessageBird or the database. Someone else's id does not
    // count an attempt against the owner. Same answer for "not yours" and "unknown".
    const reservation = await this.records.reserve(pendingKey(verificationId), {
      counterField: 'attempts',
      max: MAX_VERIFY_ATTEMPTS,
      match: { userId },
      deleteWhenFull: true,
    });
    if (reservation.outcome === 'full') {
      throw new BadRequestException('Too many attempts. Request a new code.');
    }
    if (reservation.outcome !== 'ok') {
      throw new BadRequestException('Verification not found or expired. Request a new code.');
    }
    const attempts = Number(reservation.record.attempts);
    const phoneNumber = reservation.record.phoneNumber ?? '';

    // Before the code is consumed, so a taken number does not burn the OTP.
    await this.assertNumberAvailable(userId, phoneNumber);

    const result = await this.verifyCode(verificationId, code);
    if (!result.success) {
      // The attempt was already counted. Nothing is written back after the
      // awaits: a late write could re-add an entry a success already removed.
      if (attempts >= MAX_VERIFY_ATTEMPTS) {
        await this.records.delete(pendingKey(verificationId));
      }
      return result;
    }

    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { phoneVerified: true, phoneNumber },
      });
    } catch (error: unknown) {
      // Unique phone_number: someone else verified it between the check and now
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('This phone number is already in use');
      }
      throw error;
    }

    await this.records.delete(pendingKey(verificationId));
    this.logger.log(`Phone verified for user ${userId}`);
    return result;
  }

  /** Status of a verification the user started; unknown or foreign ids are a 404. */
  async getVerificationStatusFor(
    userId: string,
    verificationId: string
  ): Promise<VerificationStatus> {
    this.assertConfigured();
    // Same answer for "not yours" and "does not exist"
    const entry = await this.records.get(pendingKey(verificationId));
    if (!entry || entry.userId !== userId) {
      throw new NotFoundException('Verification not found');
    }
    try {
      return await this.getVerificationStatus(verificationId);
    } catch {
      throw new NotFoundException('Verification not found');
    }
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

  /**
   * Mask phone number for logging (privacy)
   */
  private maskPhone(phone: string): string {
    if (phone.length <= 4) return '****';
    return phone.slice(0, -4).replace(/\d/g, '*') + phone.slice(-4);
  }
}
