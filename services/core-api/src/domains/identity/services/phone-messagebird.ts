/**
 * Phone verification: MessageBird SDK interop, shared types, constants and error mapping.
 *
 * @module PhoneService
 */

// MessageBird SDK - handle both ESM and CJS exports
import messagebirdModule = require('messagebird');

export type MessageBirdClient = messagebirdModule.MessageBird;
type MessageBirdFactory = (apiKey: string) => MessageBirdClient;
/** The SDK attaches the API error details to the Error it passes to its callbacks. */
export type MessageBirdError = Error & {
  statusCode?: number;
  errors?: { code?: number; description?: string }[];
};
// Only the default-export interop is narrowed here; the client keeps the SDK's own types.
const messagebirdExports = messagebirdModule as unknown as MessageBirdFactory & {
  default?: MessageBirdFactory;
};
export const initMessageBird: MessageBirdFactory = messagebirdExports.default || messagebirdExports;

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
export const PENDING_TTL_MS = 6 * 60 * 1000;
/** Wrong codes allowed per verification before it must be requested again. */
export const MAX_VERIFY_ATTEMPTS = 5;

/**
 * Store key of a pending verification (verificationId -> who asked for it and for which number):
 * a hash { userId, phoneNumber, attempts } with a TTL, kept in Redis so any instance can confirm a
 * code another instance sent (in-process fallback without Redis). The attempt counter is reserved
 * atomically in the store, so the cap holds across instances too.
 */
export const pendingKey = (verificationId: string) => `phone:otp:${verificationId}`;

/** The error to reject a failed send with: explicit provider refusals are DefiniteSendFailure. */
export function sendFailure(err: MessageBirdError): Error {
  const explicit = (Array.isArray(err.errors) && err.errors.length > 0) || err.statusCode === 503;
  return explicit
    ? new DefiniteSendFailure('Failed to send verification code')
    : new Error('Failed to send verification code');
}

/** Map a failed verify call to the result returned to the caller. */
export function verifyFailureResult(err: MessageBirdError): VerifyCodeResult {
  const errorCode = err.errors?.[0]?.code;
  const errorDesc = err.errors?.[0]?.description || 'Unknown error';

  if (errorCode === 10) {
    return { success: false, status: 'failed', error: 'Invalid verification code' };
  }
  if (errorCode === 20) {
    return { success: false, status: 'expired', error: 'Verification code expired' };
  }
  return { success: false, status: 'failed', error: errorDesc };
}
