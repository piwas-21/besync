/**
 * BeSync Vault Service
 *
 * Manages The Vault feature - encrypted dealbreaker storage.
 * Follows Single Responsibility Principle with encryption at service layer.
 *
 * Security:
 * - AES-256-GCM encryption for dealbreakers at rest
 * - Key derived from environment variable
 * - GDPR compliant with full delete capability
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { DealbreakersDto, VaultResponseDto } from '../dto/vault.dto';
import * as crypto from 'crypto';

@Injectable()
export class VaultService {
  private readonly logger = new Logger(VaultService.name);
  private readonly algorithm = 'aes-256-gcm';
  private readonly encryptionKey: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    // Fail fast if encryption secret is missing (OWASP A02)
    const secret = this.configService.get<string>('VAULT_ENCRYPTION_SECRET');
    if (!secret) {
      this.logger.error('VAULT_ENCRYPTION_SECRET is not set — vault encryption will fail');
      throw new Error('VAULT_ENCRYPTION_SECRET environment variable is required');
    }
    const salt = this.configService.get<string>('VAULT_ENCRYPTION_SALT', 'besync-vault-salt');
    this.encryptionKey = crypto.scryptSync(secret, salt, 32);
  }

  /**
   * Encrypt dealbreakers object to Base64 string
   */
  private encrypt(data: DealbreakersDto): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(this.algorithm, this.encryptionKey, iv);

    const jsonStr = JSON.stringify(data);
    let encrypted = cipher.update(jsonStr, 'utf8', 'base64');
    encrypted += cipher.final('base64');

    const authTag = cipher.getAuthTag();

    // Format: iv:authTag:encryptedData
    return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted}`;
  }

  /**
   * Decrypt Base64 string to dealbreakers object
   */
  private decrypt(encryptedData: string): DealbreakersDto {
    try {
      const parts = encryptedData.split(':');
      if (parts.length !== 3) {
        throw new Error('Invalid encrypted data format');
      }

      const [ivB64, authTagB64, encrypted] = parts as [string, string, string];
      const iv = Buffer.from(ivB64, 'base64');
      const authTag = Buffer.from(authTagB64, 'base64');

      const decipher = crypto.createDecipheriv(this.algorithm, this.encryptionKey, iv);
      decipher.setAuthTag(authTag);

      let decrypted = decipher.update(encrypted, 'base64', 'utf8');
      decrypted += decipher.final('utf8');

      return JSON.parse(decrypted) as DealbreakersDto;
    } catch (error) {
      this.logger.error('Failed to decrypt vault data', error);
      return {}; // Return empty if decryption fails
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
      dealbreakers: this.decrypt(vault.dealbreakersEncrypted),
      createdAt: vault.createdAt,
      updatedAt: vault.updatedAt,
    };
  }

  /**
   * Create or update vault dealbreakers
   */
  async upsertVault(userId: string, dealbreakers: DealbreakersDto): Promise<VaultResponseDto> {
    const encryptedData = this.encrypt(dealbreakers);

    const vault = await this.prisma.vault.upsert({
      where: { userId },
      create: {
        userId,
        dealbreakersEncrypted: encryptedData,
      },
      update: {
        dealbreakersEncrypted: encryptedData,
      },
    });

    this.logger.log(`Vault updated for user ${userId}`);

    return {
      id: vault.id,
      userId: vault.userId,
      dealbreakers,
      createdAt: vault.createdAt,
      updatedAt: vault.updatedAt,
    };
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
