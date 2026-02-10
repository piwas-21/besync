/**
 * Profile Service
 *
 * Profile management operations for BeSync users
 *
 * @module Identity/Profile
 */

import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { CreateProfileDto } from '../dto/create-profile.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';

@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a new profile for a user
   */
  async create(userId: string, dto: CreateProfileDto) {
    // Check if profile already exists
    const existing = await this.prisma.profile.findUnique({
      where: { userId },
    });

    if (existing) {
      this.logger.warn(`Profile creation failed: profile already exists for user ${userId}`);
      throw new ConflictException('Profile already exists for this user');
    }

    this.logger.log(`Creating profile for user ${userId}`);

    const profile = await this.prisma.profile.create({
      data: {
        userId,
        displayName: dto.displayName,
        dateOfBirth: new Date(dto.dateOfBirth),
        gender: dto.gender,
        bio: dto.bio,
        latitude: dto.latitude,
        longitude: dto.longitude,
        datingMode: dto.datingMode,
      },
    });

    this.logger.log(`Profile created successfully for user ${userId}`);

    return this.toPublicProfile(profile);
  }

  /**
   * Find profile by user ID (includes photos)
   */
  async findByUserId(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      include: {
        photos: true,
        prompts: {
          include: {
            prompt: { select: { id: true, text: true, category: true } },
          },
          orderBy: { order: 'asc' },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    return this.toPublicProfile(profile);
  }

  /**
   * Update an existing profile
   */
  async update(userId: string, dto: UpdateProfileDto) {
    // Check if profile exists
    const existing = await this.prisma.profile.findUnique({
      where: { userId },
    });

    if (!existing) {
      throw new NotFoundException('Profile not found');
    }

    this.logger.log(`Updating profile for user ${userId}`);

    const updateData: Record<string, unknown> = {};

    if (dto.displayName !== undefined) updateData.displayName = dto.displayName;
    if (dto.dateOfBirth !== undefined) updateData.dateOfBirth = new Date(dto.dateOfBirth);
    if (dto.gender !== undefined) updateData.gender = dto.gender;
    if (dto.bio !== undefined) updateData.bio = dto.bio;
    if (dto.latitude !== undefined) updateData.latitude = dto.latitude;
    if (dto.longitude !== undefined) updateData.longitude = dto.longitude;
    if (dto.datingMode !== undefined) updateData.datingMode = dto.datingMode;

    const profile = await this.prisma.profile.update({
      where: { userId },
      data: updateData,
      include: {
        photos: true,
        prompts: {
          include: {
            prompt: { select: { id: true, text: true, category: true } },
          },
          orderBy: { order: 'asc' },
        },
      },
    });

    return this.toPublicProfile(profile);
  }

  /**
   * Find profile by profile ID (public view)
   */
  async findById(id: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id },
      include: {
        photos: true,
        prompts: {
          include: {
            prompt: { select: { id: true, text: true, category: true } },
          },
          orderBy: { order: 'asc' },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    return this.toPublicProfile(profile);
  }

  /**
   * Check if user has a profile
   */
  async hasProfile(userId: string): Promise<boolean> {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { id: true },
    });

    return !!profile;
  }

  /**
   * Convert profile to public view (calculates age, removes sensitive data)
   */
  private toPublicProfile(profile: any) {
    const { dateOfBirth, ...rest } = profile;
    const age = this.calculateAge(dateOfBirth);
    return { ...rest, age };
  }

  /**
   * Calculate age from date of birth
   */
  private calculateAge(dateOfBirth: Date): number {
    const today = new Date();
    const birth = new Date(dateOfBirth);
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age;
  }
}
