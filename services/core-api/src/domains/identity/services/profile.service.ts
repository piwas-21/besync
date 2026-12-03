/**
 * Profile Service
 * Profile management operations for BeSync users
 *
 * @module Identity/Profile
 */

import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService } from '../../../common/storage/storage.service';
import { CreateProfileDto } from '../dto/create-profile.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';
import {
  calculateAge,
  PUBLIC_PROFILE_SELECT,
  toPublicProfileView,
  type PublicProfile,
} from '../dto/public-profile.dto';
import { publicDistanceKm, snapToDistanceGrid } from '../../../common/geo/distance';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import {
  LOCATION_RATE_LIMITED,
  PROFILE_LOCATION_RATE_LIMIT,
} from '../constants/profile-rate-limits';
import { computeProfileCompleteness } from './profile-completeness';
import { byCodeUnit } from '../../../common/ordering/code-unit-order';

/** Scalar detail columns: the DTO value (incl. null = clear) is written as is. */
const DETAIL_SCALAR_FIELDS = [
  'heightCm',
  'jobTitle',
  'homeCity',
  'educationLevel',
  'exercise',
  'drinking',
  'smoking',
  'cannabis',
  'kidsHas',
  'kidsWants',
  'starSign',
] as const;

/** List detail columns: null and [] both store an empty list. */
const DETAIL_LIST_FIELDS = [
  'languages',
  'interests',
  'lookingFor',
  'values',
  'causes',
  'hiddenFields',
] as const;

/**
 * T-206: the favorite interest must be one of the profile's own interests. Returns the value to
 * write, or undefined to leave the column alone. An explicit value that is not among the
 * resulting interests is a 400; a stored favorite whose interest was just removed is cleared.
 */
function resolveFavoriteInterest(
  existing: { interests?: readonly string[] | null; favoriteInterest?: string | null },
  dto: { interests?: readonly string[] | null; favoriteInterest?: string | null }
): string | null | undefined {
  const interests =
    dto.interests !== undefined ? (dto.interests ?? []) : (existing.interests ?? []);
  if (dto.favoriteInterest !== undefined) {
    if (dto.favoriteInterest !== null && !interests.includes(dto.favoriteInterest)) {
      throw new BadRequestException('favoriteInterest must be one of your interests');
    }
    return dto.favoriteInterest;
  }
  const stored = existing.favoriteInterest;
  return stored && !interests.includes(stored) ? null : undefined;
}

/** Minimal shape needed to decide whether a viewer may see a profile. */
interface ViewableProfile {
  id: string;
  userId: string;
  user: { accountStatus: string; deletedAt: Date | null; profilePausedAt?: Date | null } | null;
}

@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    /** Redis-backed rolling windows shared by every instance (in-process fallback without Redis). */
    private readonly windows: SlidingWindowService
  ) {}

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
        datingMode: dto.datingMode as any,
      },
    });

    this.logger.log(`Profile created successfully for user ${userId}`);

    return this.toOwnerProfile(profile);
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

    return this.toOwnerProfile(profile);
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

    for (const field of DETAIL_SCALAR_FIELDS) {
      if (dto[field] !== undefined) updateData[field] = dto[field];
    }
    for (const field of DETAIL_LIST_FIELDS) {
      if (dto[field] !== undefined) updateData[field] = dto[field] ?? [];
    }

    // T-219: hiding religion or politics here also drops their consent-flow visible flag, so the
    // two stay in step. Showing them again needs the consent flow (the flag is not set from here).
    if (Array.isArray(updateData.hiddenFields)) {
      const hidden = updateData.hiddenFields as readonly string[];
      if (hidden.includes('religion')) updateData.religionVisible = false;
      if (hidden.includes('politics')) updateData.politicsVisible = false;
    }

    // T-126: counted before anything is written, so a refused request writes nothing.
    const locationSlot = await this.consumeLocationSlot(userId, existing, dto);

    try {
      const profile = await this.writeProfile(userId, dto, updateData);

      return this.toOwnerProfile(profile);
    } catch (error) {
      // The position did not change after all: give the slot back.
      if (locationSlot) await this.windows.refund(locationSlot.key, locationSlot.token);
      throw error;
    }
  }

  /**
   * Writes the update. The favorite interest depends on the stored interests (T-206), so a request
   * that touches either runs in one transaction that locks the profile row first (FOR UPDATE),
   * re-reads the stored interests and favorite, resolves the favorite and writes. Two concurrent
   * requests (one removing an interest, one choosing it as favorite) then serialize and the
   * favorite can never end up outside the interests. Other requests write directly.
   */
  private async writeProfile(
    userId: string,
    dto: UpdateProfileDto,
    updateData: Record<string, unknown>
  ) {
    const include = {
      photos: true,
      prompts: {
        include: { prompt: { select: { id: true, text: true, category: true } } },
        orderBy: { order: 'asc' as const },
      },
    };
    if (dto.interests === undefined && dto.favoriteInterest === undefined) {
      return this.prisma.profile.update({ where: { userId }, data: updateData, include });
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "profiles" WHERE "user_id" = ${userId}::uuid FOR UPDATE`;
      const locked = await tx.profile.findUnique({
        where: { userId },
        select: { interests: true, favoriteInterest: true },
      });
      if (!locked) throw new NotFoundException('Profile not found');
      const favoriteInterest = resolveFavoriteInterest(locked, dto);
      const data =
        favoriteInterest === undefined ? updateData : { ...updateData, favoriteInterest };
      return tx.profile.update({ where: { userId }, data, include });
    });
  }

  /**
   * Distance probing guard (T-126): moving your own position and reading `distanceKm` of a
   * target trilaterates them. Counts one slot of {@link PROFILE_LOCATION_RATE_LIMIT} only when
   * the request carries a coordinate AND the new position, snapped to the distance grid, differs
   * from the stored snapped position. Over the limit: 429 with code LOCATION_RATE_LIMITED.
   * Returns the slot (to refund when the write fails), or null when nothing was counted.
   */
  private async consumeLocationSlot(
    userId: string,
    existing: { latitude: number | null; longitude: number | null },
    dto: UpdateProfileDto
  ): Promise<{ key: string; token: string } | null> {
    if (dto.latitude === undefined && dto.longitude === undefined) return null;
    const snap = (value: number | null | undefined) =>
      typeof value === 'number' ? snapToDistanceGrid(value) : null;
    const changed =
      snap(dto.latitude ?? existing.latitude) !== snap(existing.latitude) ||
      snap(dto.longitude ?? existing.longitude) !== snap(existing.longitude);
    if (!changed) return null;

    const { name, limit, ttl } = PROFILE_LOCATION_RATE_LIMIT;
    const key = `${name}:user:${userId}`;
    const result = await this.windows.tryConsume(key, limit, ttl);
    if (!result.allowed) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          message: 'You changed your location too often. Try again later.',
          code: LOCATION_RATE_LIMITED,
          retryAfterSeconds: Math.ceil(result.retryAfterMs / 1000),
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }
    return { key, token: result.token as string };
  }

  /**
   * Public view of another user's profile (GET /profiles/:id).
   *
   * `id` may be the profile id or the user id (discovery hands out user ids).
   * Missing, inactive, deleted and blocked-either-way profiles are all the same
   * 404, so a block is never revealed. Only allow-listed fields are loaded and
   * returned: no coordinates, routine patterns, voice signature or ghosting flags.
   */
  async findPublicById(viewerId: string, id: string): Promise<PublicProfile> {
    const profile = await this.prisma.profile.findFirst({
      where: { OR: [{ id }, { userId: id }] },
      select: PUBLIC_PROFILE_SELECT,
    });

    await this.assertViewable(viewerId, profile);

    const visible = profile as NonNullable<typeof profile>;
    const distanceKm =
      visible.userId === viewerId
        ? undefined
        : await this.distanceBetween(viewerId, visible.userId);

    return toPublicProfileView(visible, new Date(), distanceKm);
  }

  /**
   * Coarse public distance (see common/geo/distance.ts), undefined when a position is unknown.
   * The coordinates are loaded by this internal query only, never by the public select, and
   * only the rounded kilometre figure leaves this method.
   */
  private async distanceBetween(
    viewerId: string,
    targetUserId: string
  ): Promise<number | undefined> {
    const rows = await this.prisma.profile.findMany({
      where: { userId: { in: [viewerId, targetUserId] } },
      select: { userId: true, latitude: true, longitude: true },
    });
    return publicDistanceKm(
      rows.find((row) => row.userId === viewerId),
      rows.find((row) => row.userId === targetUserId)
    );
  }

  /**
   * Resolve a profile (by profile id or user id) the viewer is allowed to see,
   * or throw the uniform 404. Used by endpoints that expose parts of a profile.
   */
  async resolveVisibleProfile(
    viewerId: string,
    id: string
  ): Promise<{ id: string; userId: string }> {
    const profile = await this.prisma.profile.findFirst({
      where: { OR: [{ id }, { userId: id }] },
      select: {
        id: true,
        userId: true,
        user: { select: { accountStatus: true, deletedAt: true, profilePausedAt: true } },
      },
    });

    await this.assertViewable(viewerId, profile);

    const visible = profile as NonNullable<typeof profile>;
    return { id: visible.id, userId: visible.userId };
  }

  /**
   * Throw NotFound unless `profile` exists, its account is ACTIVE and not deleted,
   * and there is no block between viewer and owner in either direction.
   */
  private async assertViewable(viewerId: string, profile: ViewableProfile | null): Promise<void> {
    if (
      !profile ||
      !profile.user ||
      profile.user.accountStatus !== 'ACTIVE' ||
      profile.user.deletedAt
    ) {
      throw new NotFoundException('Profile not found');
    }

    if (profile.userId === viewerId) return;

    const block = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerUserId: viewerId, blockedUserId: profile.userId },
          { blockerUserId: profile.userId, blockedUserId: viewerId },
        ],
      },
      select: { id: true },
    });
    if (block) {
      throw new NotFoundException('Profile not found');
    }

    // T-075: a paused profile is only visible to its owner and to people it is matched with;
    // everyone else gets the same 404 as for an unavailable profile.
    if (profile.user.profilePausedAt && !(await this.isMatched(viewerId, profile.userId))) {
      throw new NotFoundException('Profile not found');
    }
  }

  private async isMatched(viewerId: string, ownerId: string): Promise<boolean> {
    const [user1Id, user2Id] = [viewerId, ownerId].map((id) => id.toLowerCase()).sort(byCodeUnit);
    const match = await this.prisma.match.findFirst({
      where: { user1Id, user2Id, status: { in: ['ACTIVE', 'UNMATCHED'] } },
      select: { id: true },
    });
    return match !== null;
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
   * The owner's own view of their profile (age instead of date of birth).
   * Only ever returned to the profile's owner; other users get {@link findPublicById}.
   *
   * Adds `completeness` (T-116), derived from the loaded `photos` and `prompts`.
   * findByUserId and update load both; create loads neither, which is correct
   * because a freshly created profile has no photos or prompts.
   */
  private toOwnerProfile(profile: any) {
    const { dateOfBirth, ...rest } = profile;
    const age = calculateAge(dateOfBirth);
    return { ...rest, age, completeness: computeProfileCompleteness(profile) };
  }

  // ============================================================
  // VOICE PROMPTS
  // ============================================================

  /**
   * Generate presigned upload URL for a voice prompt and save metadata.
   */
  async getVoiceUploadUrl(userId: string, promptId: string, duration: number) {
    // Verify prompt belongs to user
    const profilePrompt = await this.prisma.profilePrompt.findFirst({
      where: { id: promptId, profile: { userId } },
    });

    if (!profilePrompt) {
      throw new NotFoundException('Profile prompt not found');
    }

    const key = this.storage.generateVoiceKey(userId, promptId);
    const { url, expiresIn } = await this.storage.getPresignedUploadUrl(key, 'audio/mp4', 300);
    const voiceUrl = this.storage.getPublicUrl(key);

    // Save voice URL and duration to the prompt
    await this.prisma.profilePrompt.update({
      where: { id: promptId },
      data: { voiceUrl, voiceDuration: duration },
    });

    this.logger.log(`Voice upload URL generated for prompt ${promptId}`);

    return { uploadUrl: url, voiceUrl, key, expiresIn };
  }

  /**
   * Remove voice from a profile prompt.
   */
  async removeVoicePrompt(userId: string, promptId: string) {
    const profilePrompt = await this.prisma.profilePrompt.findFirst({
      where: { id: promptId, profile: { userId } },
    });

    if (!profilePrompt) {
      throw new NotFoundException('Profile prompt not found');
    }

    // Delete from R2
    const key = this.storage.generateVoiceKey(userId, promptId);
    await this.storage.deleteObject(key);

    // Nullify in DB
    await this.prisma.profilePrompt.update({
      where: { id: promptId },
      data: { voiceUrl: null, voiceDuration: null },
    });

    this.logger.log(`Voice removed from prompt ${promptId}`);
  }
}
