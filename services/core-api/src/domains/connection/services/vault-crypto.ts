/**
 * Pure crypto helpers for the retired Vault (AES-256-GCM, versioned envelope bound to the owner
 * through AAD). VaultService owns config, logging and persistence; see its header for the design.
 */

import { InternalServerErrorException, Logger } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { DealbreakersDto } from '../dto/vault.dto';

const ALGORITHM = 'aes-256-gcm';
export const KEY_LENGTH_BYTES = 32;
const AUTH_TAG_LENGTH_BYTES = 16;
const V1_IV_LENGTH_BYTES = 12;
const LEGACY_IV_LENGTH_BYTES = 16;
const ENVELOPE_VERSION = 'v1';
const AAD_CONTEXT = 'besync-vault-v1';
export const DEFAULT_SALT = 'besync-vault-salt';
/** Minimum length of the configured secret (the key itself is scrypt-derived to 32 bytes). */
export const MIN_SECRET_LENGTH = 32;
/** Placeholder / sample values that must never be used as the production secret. */
export const PLACEHOLDER_PATTERNS: readonly RegExp[] = [
  /change[-_ ]?(me|this)/i,
  /^your[-_]/i,
  /dev-secret-for-local-testing/i,
  /^(secret|password|changeme|test|example)$/i,
];

/**
 * Thrown when stored vault ciphertext cannot be decrypted (tampering, wrong
 * user, wrong/rotated-away key, corruption). The message is deliberately
 * generic; details are logged server-side without plaintext or key material.
 */
export class VaultDecryptionException extends InternalServerErrorException {
  constructor() {
    super('Vault data could not be read');
  }
}

type DecryptFailureReason =
  | 'malformed_envelope'
  | 'bad_iv_length'
  | 'bad_tag_length'
  | 'authentication_failed'
  | 'legacy_not_allowed'
  | 'invalid_payload';

export class VaultCryptoError extends Error {
  constructor(readonly reason: DecryptFailureReason) {
    super(reason);
    this.name = 'VaultCryptoError';
  }
}

export interface DecryptResult {
  data: DealbreakersDto;
  /** True when the row is legacy-format or was sealed with the previous key. */
  needsUpgrade: boolean;
}

export interface VaultKeyring {
  currentKey: Buffer;
  previousKey: Buffer | null;
  allowLegacy: boolean;
}

export function scryptKey(envName: string, secret: string, salt: string): Buffer {
  const key = crypto.scryptSync(secret, salt, KEY_LENGTH_BYTES);
  if (key.length !== KEY_LENGTH_BYTES) {
    throw new Error(`${envName} did not derive a ${KEY_LENGTH_BYTES}-byte key`);
  }
  return key;
}

/**
 * The previous secret is decrypt-only and may be a short legacy secret
 * (otherwise a deployment could never rotate away from it).
 */
export function derivePreviousKey(secret: string, salt: string, logger: Logger): Buffer {
  // env-example: VAULT_ENCRYPTION_SECRET_PREVIOUS
  const envName = 'VAULT_ENCRYPTION_SECRET_PREVIOUS';
  if (secret.length < MIN_SECRET_LENGTH) {
    logger.warn(
      `${envName} is shorter than ${MIN_SECRET_LENGTH} characters; ` +
        'it is accepted for decrypting legacy rows only. Re-save vaults and remove it.'
    );
  }
  return scryptKey(envName, secret, salt);
}

function buildAad(userId: string): Buffer {
  return Buffer.from(`${AAD_CONTEXT}:${userId}`, 'utf8');
}

/**
 * Encrypt dealbreakers into a versioned envelope bound to `userId`.
 * Format: v1:<iv>:<authTag>:<ciphertext> (base64 fields)
 */
export function encryptEnvelope(key: Buffer, userId: string, data: DealbreakersDto): string {
  const iv = crypto.randomBytes(V1_IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  cipher.setAAD(buildAad(userId));

  const encrypted = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    ENVELOPE_VERSION,
    iv.toString('base64'),
    authTag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':');
}

/** Returns plaintext, or null when authentication fails for this key. */
function tryDecrypt(
  key: Buffer,
  iv: Buffer,
  authTag: Buffer,
  ciphertext: Buffer,
  aad: Buffer | null
): string | null {
  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });
    if (aad) {
      decipher.setAAD(aad);
    }
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** The base64 fields of a stored envelope: `v1:<iv>:<tag>:<ct>` or the legacy `<iv>:<tag>:<ct>`. */
function splitEnvelope(stored: string): {
  ivB64: string;
  tagB64: string;
  ctB64: string;
  isLegacy: boolean;
} {
  const parts = stored.split(':');
  if (parts.length === 4 && parts[0] === ENVELOPE_VERSION) {
    const [, ivB64, tagB64, ctB64] = parts as [string, string, string, string];
    return { ivB64, tagB64, ctB64, isLegacy: false };
  }
  if (parts.length === 3) {
    const [ivB64, tagB64, ctB64] = parts as [string, string, string];
    return { ivB64, tagB64, ctB64, isLegacy: true };
  }
  throw new VaultCryptoError('malformed_envelope');
}

/** Parses a decrypted payload; anything but a JSON object is an invalid payload. */
function parseDealbreakers(plaintext: string): DealbreakersDto {
  let data: DealbreakersDto;
  try {
    data = JSON.parse(plaintext) as DealbreakersDto;
  } catch {
    throw new VaultCryptoError('invalid_payload');
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new VaultCryptoError('invalid_payload');
  }
  return data;
}

/** Decrypt a stored envelope; throws VaultCryptoError with a reason code on any failure. */
export function decryptEnvelope(
  keyring: VaultKeyring,
  userId: string,
  stored: string
): DecryptResult {
  const { ivB64, tagB64, ctB64, isLegacy } = splitEnvelope(stored);

  if (isLegacy && !keyring.allowLegacy) {
    throw new VaultCryptoError('legacy_not_allowed');
  }

  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(ctB64, 'base64');

  if (iv.length !== (isLegacy ? LEGACY_IV_LENGTH_BYTES : V1_IV_LENGTH_BYTES)) {
    throw new VaultCryptoError('bad_iv_length');
  }
  if (authTag.length !== AUTH_TAG_LENGTH_BYTES) {
    throw new VaultCryptoError('bad_tag_length');
  }

  const aad = isLegacy ? null : buildAad(userId);
  const candidates: Array<{ key: Buffer; isPrevious: boolean }> = [
    { key: keyring.currentKey, isPrevious: false },
    ...(keyring.previousKey ? [{ key: keyring.previousKey, isPrevious: true }] : []),
  ];

  for (const { key, isPrevious } of candidates) {
    const plaintext = tryDecrypt(key, iv, authTag, ciphertext, aad);
    if (plaintext === null) {
      continue;
    }
    return { data: parseDealbreakers(plaintext), needsUpgrade: isLegacy || isPrevious };
  }
  throw new VaultCryptoError('authentication_failed');
}
