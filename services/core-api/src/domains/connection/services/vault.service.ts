/**
 * BeSync Vault Service
 *
 * RETIRED (T-222): the Vault screen and its endpoints are gone; the values live in the Discover
 * filter settings now (VaultMigrationService copies them on first read). This service stays for the
 * grace period only: it decrypts the retained rows for that copy and for the GDPR export, and the
 * rows are erased with the account. A follow-up drops the table once the move is confirmed.
 * Original design: encrypted dealbreaker storage with encryption at the service layer.
 *
 * Security:
 * - AES-256-GCM, 12-byte random IV, 16-byte auth tag (length enforced on decrypt)
 * - Ciphertext is bound to its owner via AAD (context string + userId), so a
 *   ciphertext copied into another user's row fails authentication
 * - Versioned envelope `v1:<iv>:<tag>:<ciphertext>` (base64 fields); rows written
 *   by the legacy format `<iv>:<tag>:<ciphertext>` (16-byte IV, no AAD) still
 *   decrypt and are upgraded the next time the vault is saved
 * - Key rotation: VAULT_ENCRYPTION_SECRET (current) plus optional
 *   VAULT_ENCRYPTION_SECRET_PREVIOUS (decrypt-only); every save re-encrypts
 *   with the current key
 * - VAULT_ALLOW_LEGACY=false refuses legacy (non-AAD) rows once they are migrated
 * - Saves are conditional on the row still holding the ciphertext we decrypted
 * - A row that cannot be decrypted is never overwritten and never read as `{}`
 * - GDPR compliant with full delete capability
 */

import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { DealbreakersDto, VaultResponseDto } from '../dto/vault.dto';
import * as crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH_BYTES = 32;
const AUTH_TAG_LENGTH_BYTES = 16;
const V1_IV_LENGTH_BYTES = 12;
const LEGACY_IV_LENGTH_BYTES = 16;
const ENVELOPE_VERSION = 'v1';
const AAD_CONTEXT = 'besync-vault-v1';
const DEFAULT_SALT = 'besync-vault-salt';
/** Minimum length of the configured secret (the key itself is scrypt-derived to 32 bytes). */
export const MIN_SECRET_LENGTH = 32;
/** Placeholder / sample values that must never be used as the production secret. */
const PLACEHOLDER_PATTERNS: readonly RegExp[] = [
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

class VaultCryptoError extends Error {
  constructor(readonly reason: DecryptFailureReason) {
    super(reason);
    this.name = 'VaultCryptoError';
  }
}

const MAX_UPSERT_ATTEMPTS = 2;

interface VaultRow {
  id: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface DecryptResult {
  data: DealbreakersDto;
  /** True when the row is legacy-format or was sealed with the previous key. */
  needsUpgrade: boolean;
}

@Injectable()
export class VaultService {
  private readonly logger = new Logger(VaultService.name);
  private readonly currentKey: Buffer;
  private readonly previousKey: Buffer | null;
  private readonly allowLegacy: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService
  ) {
    // Empty string counts as unset for both salts.
    const salt = this.configService.get<string>('VAULT_ENCRYPTION_SALT') || DEFAULT_SALT;
    const previousSalt = this.configService.get<string>('VAULT_ENCRYPTION_SALT_PREVIOUS') || salt;

    this.currentKey = this.deriveCurrentKey(salt);

    const previousSecret = this.configService.get<string>('VAULT_ENCRYPTION_SECRET_PREVIOUS');
    const previous = previousSecret ? this.derivePreviousKey(previousSecret, previousSalt) : null;
    this.previousKey = previous && !previous.equals(this.currentKey) ? previous : null;

    // Legacy (non-AAD) rows stay readable unless explicitly disabled.
    const legacyFlag = this.configService.get<string>('VAULT_ALLOW_LEGACY');
    this.allowLegacy = !['false', '0'].includes((legacyFlag ?? '').trim().toLowerCase());
  }

  /**
   * Derive the current key; fail fast (OWASP A02) when missing, too short, or
   * (in production) a known placeholder value.
   */
  private deriveCurrentKey(salt: string): Buffer {
    // env-example: VAULT_ENCRYPTION_SECRET
    const envName = 'VAULT_ENCRYPTION_SECRET';
    const secret = this.configService.get<string>(envName);
    if (!secret) {
      this.logger.error(`${envName} is not set — vault encryption will fail`);
      throw new Error(`${envName} environment variable is required`);
    }
    if (secret.length < MIN_SECRET_LENGTH) {
      throw new Error(
        `${envName} must be at least ${MIN_SECRET_LENGTH} characters long ` +
          `(it is derived to a ${KEY_LENGTH_BYTES}-byte AES-256 key)`
      );
    }
    if (
      this.configService.get<string>('NODE_ENV') === 'production' &&
      PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(secret))
    ) {
      throw new Error(`${envName} is still set to a placeholder value; configure a real secret`);
    }
    return this.scrypt(envName, secret, salt);
  }

  /**
   * The previous secret is decrypt-only and may be a short legacy secret
   * (otherwise a deployment could never rotate away from it).
   */
  private derivePreviousKey(secret: string, salt: string): Buffer {
    // env-example: VAULT_ENCRYPTION_SECRET_PREVIOUS
    const envName = 'VAULT_ENCRYPTION_SECRET_PREVIOUS';
    if (secret.length < MIN_SECRET_LENGTH) {
      this.logger.warn(
        `${envName} is shorter than ${MIN_SECRET_LENGTH} characters; ` +
          'it is accepted for decrypting legacy rows only. Re-save vaults and remove it.'
      );
    }
    return this.scrypt(envName, secret, salt);
  }

  private scrypt(envName: string, secret: string, salt: string): Buffer {
    const key = crypto.scryptSync(secret, salt, KEY_LENGTH_BYTES);
    if (key.length !== KEY_LENGTH_BYTES) {
      throw new Error(`${envName} did not derive a ${KEY_LENGTH_BYTES}-byte key`);
    }
    return key;
  }

  private buildAad(userId: string): Buffer {
    return Buffer.from(`${AAD_CONTEXT}:${userId}`, 'utf8');
  }

  /**
   * Encrypt dealbreakers into a versioned envelope bound to `userId`.
   * Format: v1:<iv>:<authTag>:<ciphertext> (base64 fields)
   */
  private encrypt(userId: string, data: DealbreakersDto): string {
    const iv = crypto.randomBytes(V1_IV_LENGTH_BYTES);
    const cipher = crypto.createCipheriv(ALGORITHM, this.currentKey, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });
    cipher.setAAD(this.buildAad(userId));

    const encrypted = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return [
      ENVELOPE_VERSION,
      iv.toString('base64'),
      authTag.toString('base64'),
      encrypted.toString('base64'),
    ].join(':');
  }

  /**
   * Decrypt a stored envelope. Throws VaultDecryptionException on any failure
   * (never returns an empty object in place of unreadable data).
   */
  private decrypt(userId: string, stored: string): DecryptResult {
    try {
      return this.decryptOrThrow(userId, stored);
    } catch (error) {
      // Log only a reason code: never plaintext, key material or raw error text
      // (JSON.parse messages can echo plaintext fragments).
      const reason = error instanceof VaultCryptoError ? error.reason : 'unexpected_error';
      this.logger.error(`Failed to decrypt vault data for user ${userId} (reason: ${reason})`);
      throw new VaultDecryptionException();
    }
  }

  private decryptOrThrow(userId: string, stored: string): DecryptResult {
    const parts = stored.split(':');

    let ivB64: string;
    let tagB64: string;
    let ctB64: string;
    let isLegacy: boolean;
    if (parts.length === 4 && parts[0] === ENVELOPE_VERSION) {
      [, ivB64, tagB64, ctB64] = parts as [string, string, string, string];
      isLegacy = false;
    } else if (parts.length === 3) {
      [ivB64, tagB64, ctB64] = parts as [string, string, string];
      isLegacy = true;
    } else {
      throw new VaultCryptoError('malformed_envelope');
    }

    if (isLegacy && !this.allowLegacy) {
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

    const aad = isLegacy ? null : this.buildAad(userId);
    const candidates: Array<{ key: Buffer; isPrevious: boolean }> = [
      { key: this.currentKey, isPrevious: false },
      ...(this.previousKey ? [{ key: this.previousKey, isPrevious: true }] : []),
    ];

    for (const { key, isPrevious } of candidates) {
      const plaintext = this.tryDecrypt(key, iv, authTag, ciphertext, aad);
      if (plaintext === null) {
        continue;
      }
      let data: DealbreakersDto;
      try {
        data = JSON.parse(plaintext) as DealbreakersDto;
      } catch {
        throw new VaultCryptoError('invalid_payload');
      }
      if (data === null || typeof data !== 'object' || Array.isArray(data)) {
        throw new VaultCryptoError('invalid_payload');
      }
      return { data, needsUpgrade: isLegacy || isPrevious };
    }
    throw new VaultCryptoError('authentication_failed');
  }

  /** Returns plaintext, or null when authentication fails for this key. */
  private tryDecrypt(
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

  /**
   * Get vault for a user
   */
  async getVault(userId: string): Promise<VaultResponseDto | null> {
    const vault = await this.prisma.vault.findUnique({
      where: { userId },
    });

    if (!vault) {
      return null;
    }

    return {
      id: vault.id,
      userId: vault.userId,
      dealbreakers: this.decrypt(userId, vault.dealbreakersEncrypted).data,
      migratedToFiltersAt: vault.migratedToFiltersAt ?? null,
      createdAt: vault.createdAt,
      updatedAt: vault.updatedAt,
    };
  }

  /**
   * Create or update vault dealbreakers.
   *
   * Always re-encrypts with the current key in the current envelope version,
   * which upgrades legacy / previous-key rows. If a row already exists but its
   * ciphertext cannot be decrypted, the save is refused (500) rather than
   * silently overwriting data we could not read.
   */
  async upsertVault(userId: string, dealbreakers: DealbreakersDto): Promise<VaultResponseDto> {
    // The overwrite is conditional on the row still holding the ciphertext we
    // verified as decryptable; on a concurrent change we re-read once, then 409.
    for (let attempt = 0; attempt < MAX_UPSERT_ATTEMPTS; attempt++) {
      const existing = await this.prisma.vault.findUnique({ where: { userId } });
      const encryptedData = this.encrypt(userId, dealbreakers);

      let vault: VaultRow | null;
      if (existing) {
        const { needsUpgrade } = this.decrypt(userId, existing.dealbreakersEncrypted);
        if (needsUpgrade) {
          this.logger.log(`Upgrading vault encryption for user ${userId}`);
        }
        const { count } = await this.prisma.vault.updateMany({
          where: { userId, dealbreakersEncrypted: existing.dealbreakersEncrypted },
          data: { dealbreakersEncrypted: encryptedData },
        });
        vault = count === 1 ? await this.prisma.vault.findUnique({ where: { userId } }) : null;
      } else {
        vault = await this.createVault(userId, encryptedData);
      }

      if (vault) {
        this.logger.log(`Vault updated for user ${userId}`);
        return {
          id: vault.id,
          userId: vault.userId,
          dealbreakers,
          migratedToFiltersAt: null,
          createdAt: vault.createdAt,
          updatedAt: vault.updatedAt,
        };
      }
    }

    this.logger.warn(`Vault save for user ${userId} lost a concurrent-update race`);
    throw new ConflictException('Vault was modified concurrently, please retry');
  }

  /** Create the row; returns null when another request created it first. */
  private async createVault(userId: string, encryptedData: string): Promise<VaultRow | null> {
    try {
      return await this.prisma.vault.create({
        data: { userId, dealbreakersEncrypted: encryptedData },
      });
    } catch (error) {
      if ((error as { code?: string } | null)?.code === 'P2002') {
        return null;
      }
      throw error;
    }
  }

  /**
   * Delete vault (GDPR right to erasure)
   */
  async deleteVault(userId: string): Promise<void> {
    const vault = await this.prisma.vault.findUnique({
      where: { userId },
    });

    if (!vault) {
      throw new NotFoundException('Vault not found');
    }

    await this.prisma.vault.delete({
      where: { userId },
    });

    this.logger.log(`Vault deleted for user ${userId}`);
  }

  /**
   * Check if user has vault
   */
  async hasVault(userId: string): Promise<boolean> {
    const vault = await this.prisma.vault.findUnique({
      where: { userId },
      select: { id: true },
    });
    return !!vault;
  }
}
