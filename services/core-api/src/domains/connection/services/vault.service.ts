/**
 * BeSync Vault Service
 *
 * RETIRED (T-222): the Vault screen and its endpoints are gone; the values live in the Discover
 * filter settings now (VaultMigrationService copies them on first read). This service stays for the
 * grace period only: it decrypts the retained rows for that copy and for the GDPR export, and the
 * rows are erased with the account. A follow-up drops the table once the move is confirmed.
 * Original design: encrypted dealbreaker storage with encryption at the service layer.
 *
 * Security (the crypto itself lives in ./vault-crypto):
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

import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { DealbreakersDto, VaultResponseDto } from '../dto/vault.dto';
import {
  DEFAULT_SALT,
  DecryptResult,
  KEY_LENGTH_BYTES,
  MIN_SECRET_LENGTH,
  PLACEHOLDER_PATTERNS,
  VaultCryptoError,
  VaultDecryptionException,
  decryptEnvelope,
  derivePreviousKey,
  encryptEnvelope,
  scryptKey,
} from './vault-crypto';

export { MIN_SECRET_LENGTH, VaultDecryptionException };

const MAX_UPSERT_ATTEMPTS = 2;

interface VaultRow {
  id: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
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
    const previous = previousSecret
      ? derivePreviousKey(previousSecret, previousSalt, this.logger)
      : null;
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
    return scryptKey(envName, secret, salt);
  }

  /** Encrypt dealbreakers into a versioned envelope bound to `userId`. */
  private encrypt(userId: string, data: DealbreakersDto): string {
    return encryptEnvelope(this.currentKey, userId, data);
  }

  /**
   * Decrypt a stored envelope. Throws VaultDecryptionException on any failure
   * (never returns an empty object in place of unreadable data).
   */
  private decrypt(userId: string, stored: string): DecryptResult {
    try {
      return decryptEnvelope(
        {
          currentKey: this.currentKey,
          previousKey: this.previousKey,
          allowLegacy: this.allowLegacy,
        },
        userId,
        stored
      );
    } catch (error) {
      // Log only a reason code: never plaintext, key material or raw error text
      // (JSON.parse messages can echo plaintext fragments).
      const reason = error instanceof VaultCryptoError ? error.reason : 'unexpected_error';
      this.logger.error(`Failed to decrypt vault data for user ${userId} (reason: ${reason})`);
      throw new VaultDecryptionException();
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
