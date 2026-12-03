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
import {
  DefiniteSendFailure,
  MAX_VERIFY_ATTEMPTS,
  MessageBirdClient,
  MessageBirdError,
  PENDING_TTL_MS,
  SendOtpResult,
  VerificationChannel,
  VerificationStatus,
  VerifyCodeResult,
  initMessageBird,
  pendingKey,
  sendFailure,
  verifyFailureResult,
} from './phone-messagebird';

export { DefiniteSendFailure } from './phone-messagebird';
export type {
  VerificationChannel,
  SendOtpResult,
  VerifyCodeResult,
  VerificationStatus,
} from './phone-messagebird';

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
        originator: 'BeSync',
        timeout: 300, // 5 minutes
        // Note: MessageBird uses 'template' param for WhatsApp in Conversations API
        // For Verify API, it auto-selects channel based on availability
      };

      this.logger.log(`Sending ${channel} verification to ${this.maskPhone(phoneNumber)}`);

      this.client!.verify.create(phoneNumber, params, (sdkError, response) => {
        if (sdkError) {
          const err: MessageBirdError = sdkError;
          this.logger.error(`Failed to send verification: ${err.message}`);
          reject(sendFailure(err));
          return;
        }

        this.logger.log(`Verification sent: ${response!.id}`);
        resolve({
          id: response!.id,
          status: response!.status,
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
      this.client!.verify.verify(verificationId, code, (sdkError, response) => {
        if (sdkError) {
          const err: MessageBirdError = sdkError;
          this.logger.warn(
            `Verification failed: ${err.errors?.[0]?.description || 'Unknown error'}`
          );
          resolve(verifyFailureResult(err));
          return;
        }

        this.logger.log(`Verification successful: ${verificationId}`);
        resolve({
          success: true,
          status: response!.status,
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
      this.client!.verify.read(verificationId, (sdkError, response) => {
        if (sdkError) {
          const err: MessageBirdError = sdkError;
          this.logger.error(`Failed to get status: ${err.errors?.[0]?.description}`);
          reject(new Error('Verification not found'));
          return;
        }

        resolve({
          id: response!.id,
          status: response!.status,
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
