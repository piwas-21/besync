/**
 * Soul ID Service
 * 
 * Zero-Knowledge Proof verification service.
 * Verifies age/humanity on-device and only receives
 * a cryptographic "True" token from the client.
 * 
 * @module Identity/SoulId
 */

import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes, createHash } from 'crypto';
import { PrismaService } from '../../../common/prisma/prisma.service';

interface InitiateResponse {
  challengeId: string;
  challenge: string;
  expiresAt: Date;
}

interface VerifyDto {
  challengeId: string;
  proof: string;
}

interface VerifyResponse {
  verified: boolean;
  karmaBonus: number;
}

interface StatusResponse {
  verified: boolean;
}

@Injectable()
export class SoulIdService {
  // Karma bonus for Soul ID verification
  private readonly KARMA_BONUS = 1.0;
  
  // Challenge expiration time (5 minutes)
  private readonly CHALLENGE_EXPIRY_MS = 5 * 60 * 1000;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Initiate Soul ID verification by creating a challenge
   */
  async initiateVerification(userId: string): Promise<InitiateResponse> {
    // Check if user exists
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Check if already verified
    if (user.soulIdVerified) {
      throw new BadRequestException('User already verified');
    }

    // Generate cryptographic challenge
    const challenge = this.generateChallenge();
    const expiresAt = new Date(Date.now() + this.CHALLENGE_EXPIRY_MS);

    // Store challenge (Note: Need to add SoulIdChallenge model to Prisma)
    // For now, we'll simulate this
    const challengeRecord = await this.prisma.soulIdChallenge.create({
      data: {
        userId,
        challenge,
        expiresAt,
      },
    });

    return {
      challengeId: challengeRecord.id,
      challenge: challengeRecord.challenge,
      expiresAt: challengeRecord.expiresAt,
    };
  }

  /**
   * Verify the ZKP proof from the client
   */
  async verifyProof(userId: string, dto: VerifyDto): Promise<VerifyResponse> {
    // Find the challenge
    const challenge = await this.prisma.soulIdChallenge.findUnique({
      where: { id: dto.challengeId },
    });

    if (!challenge) {
      throw new BadRequestException('Challenge not found');
    }

    // Verify challenge belongs to this user
    if (challenge.userId !== userId) {
      throw new BadRequestException('Challenge does not belong to this user');
    }

    // Check if challenge expired
    if (new Date() > challenge.expiresAt) {
      throw new BadRequestException('Challenge has expired');
    }

    // Verify the proof (simplified - in production, use proper ZKP library)
    const isValidProof = this.validateProof(challenge.challenge, dto.proof);

    if (!isValidProof) {
      throw new BadRequestException('Invalid proof');
    }

    // Update user verification status
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        soulIdVerified: true,
        soulIdToken: this.hashProof(dto.proof),
      },
    });

    // Delete the used challenge
    await this.prisma.soulIdChallenge.delete({
      where: { id: dto.challengeId },
    });

    return {
      verified: true,
      karmaBonus: this.KARMA_BONUS,
    };
  }

  /**
   * Get verification status for a user
   */
  async getVerificationStatus(userId: string): Promise<StatusResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { soulIdVerified: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      verified: user.soulIdVerified,
    };
  }

  /**
   * Generate cryptographic challenge for on-device verification
   */
  private generateChallenge(): string {
    return randomBytes(32).toString('base64');
  }

  /**
   * Validate ZKP proof
   * 
   * NOTE: This is a simplified implementation.
   * In production, integrate with a proper ZKP library like:
   * - snarkjs
   * - circom
   * - zk-SNARK libraries
   */
  private validateProof(challenge: string, proof: string): boolean {
    // Simplified validation - check if proof is properly formatted
    // In production: Verify ZKP proof mathematically
    if (!proof || proof.length < 10) {
      return false;
    }

    // Check proof format (should be base64 or hex)
    const isBase64 = /^[A-Za-z0-9+/=]+$/.test(proof);
    const isHex = /^[0-9a-fA-F]+$/.test(proof);

    if (!isBase64 && !isHex) {
      return false;
    }

    // In production: Actually verify the cryptographic proof
    // For now, we accept any properly formatted proof
    return true;
  }

  /**
   * Hash the proof for storage (never store original)
   */
  private hashProof(proof: string): string {
    return createHash('sha256').update(proof).digest('hex');
  }
}
