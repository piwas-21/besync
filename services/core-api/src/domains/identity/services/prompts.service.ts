/**
 * Prompts Service
 *
 * Manages prompt catalog and user prompt answers for Rich Profile Prompts (F1)
 *
 * Features:
 * - Retrieve all active prompts grouped by category
 * - CRUD operations for user profile prompt answers
 * - Max 3 prompts per profile (quality ceiling — anti-dopamine)
 * - Same prompt cannot be used twice on one profile
 *
 * @module Identity/Prompts
 */

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { CreateProfilePromptDto } from '../dto/create-profile-prompt.dto';
import { UpdateProfilePromptDto } from '../dto/update-profile-prompt.dto';
import { PromptCategory } from '../../../../prisma/generated/prisma/client';
import { PUBLIC_PROMPT_SELECT, toPublicPromptAnswer, type PublicPromptAnswer } from '../dto/public-profile.dto';
import { ProfileService } from './profile.service';

@Injectable()
export class PromptsService {
  private readonly logger = new Logger(PromptsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly profileService: ProfileService,
  ) {}

  /**
   * Get all active prompts grouped by category
   */
  async findAllPrompts() {
    const prompts = await this.prisma.prompt.findMany({
      where: { isActive: true },
      orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }],
    });

    // Group by category
    const grouped: Record<string, typeof prompts> = Object.values(PromptCategory).reduce(
      (acc: Record<string, typeof prompts>, category) => {
        acc[category] = prompts.filter((p) => p.category === category);
        return acc;
      },
      {} as Record<string, typeof prompts>,
    );

    return {
      total: prompts.length,
      categories: Object.entries(grouped).map(([category, items]) => ({
        category,
        label: this.getCategoryLabel(category as PromptCategory),
        emoji: this.getCategoryEmoji(category as PromptCategory),
        prompts: items,
      })),
    };
  }

  /**
   * Get prompt answers for a profile
   */
  async findProfilePrompts(profileId: string) {
    const prompts = await this.prisma.profilePrompt.findMany({
      where: { profileId },
      include: {
        prompt: {
          select: {
            id: true,
            text: true,
            category: true,
          },
        },
      },
      orderBy: { order: 'asc' },
    });

    return prompts;
  }

  /**
   * Another user's prompt answers (GET /profiles/:id/prompts).
   *
   * `id` may be the profile id or the user id. Missing, inactive, deleted and
   * blocked-either-way profiles are the same 404. Only public fields come back
   * (no profileId/promptId/timestamps).
   */
  async findPublicProfilePrompts(
    viewerId: string,
    id: string,
  ): Promise<PublicPromptAnswer[]> {
    const target = await this.profileService.resolveVisibleProfile(viewerId, id);

    const rows = await this.prisma.profilePrompt.findMany({
      where: { profileId: target.id },
      select: PUBLIC_PROMPT_SELECT,
      orderBy: { order: 'asc' },
    });

    return rows.map(toPublicPromptAnswer);
  }

  /**
   * Get prompt answers for a profile by user ID
   */
  async findByUserId(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    return this.findProfilePrompts(profile.id);
  }

  /**
   * Add or update a prompt answer on user's profile
   */
  async upsertPromptAnswer(userId: string, dto: CreateProfilePromptDto) {
    // Find user's profile
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found. Create a profile first.');
    }

    // Validate prompt exists and is active
    const prompt = await this.prisma.prompt.findUnique({
      where: { id: dto.promptId },
    });

    if (!prompt || !prompt.isActive) {
      throw new NotFoundException('Prompt not found or inactive');
    }

    // Check if same prompt is already used at a different order position
    const existingWithPrompt = await this.prisma.profilePrompt.findUnique({
      where: {
        profileId_promptId: {
          profileId: profile.id,
          promptId: dto.promptId,
        },
      },
    });

    if (existingWithPrompt && existingWithPrompt.order !== dto.order) {
      throw new ConflictException(
        `This prompt is already used at position ${existingWithPrompt.order}. Remove it first or update that position.`,
      );
    }

    this.logger.log(
      `Upserting prompt answer for user ${userId} at position ${dto.order}`,
    );

    // Upsert: create or update at this order position
    const result = await this.prisma.profilePrompt.upsert({
      where: {
        profileId_order: {
          profileId: profile.id,
          order: dto.order,
        },
      },
      update: {
        promptId: dto.promptId,
        answer: dto.answer,
      },
      create: {
        profileId: profile.id,
        promptId: dto.promptId,
        answer: dto.answer,
        order: dto.order,
      },
      include: {
        prompt: {
          select: {
            id: true,
            text: true,
            category: true,
          },
        },
      },
    });

    return result;
  }

  /**
   * Update just the answer text at a specific position
   */
  async updateAnswer(userId: string, order: number, dto: UpdateProfilePromptDto) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    const existing = await this.prisma.profilePrompt.findUnique({
      where: {
        profileId_order: {
          profileId: profile.id,
          order,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`No prompt answer at position ${order}`);
    }

    return this.prisma.profilePrompt.update({
      where: { id: existing.id },
      data: { answer: dto.answer },
      include: {
        prompt: {
          select: {
            id: true,
            text: true,
            category: true,
          },
        },
      },
    });
  }

  /**
   * Remove a prompt answer from user's profile
   */
  async removePromptAnswer(userId: string, order: number) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    const existing = await this.prisma.profilePrompt.findUnique({
      where: {
        profileId_order: {
          profileId: profile.id,
          order,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`No prompt answer at position ${order}`);
    }

    await this.prisma.profilePrompt.delete({
      where: { id: existing.id },
    });

    this.logger.log(
      `Removed prompt answer at position ${order} for user ${userId}`,
    );

    return { message: `Prompt answer at position ${order} removed` };
  }

  /**
   * Get human-readable category label
   */
  private getCategoryLabel(category: PromptCategory): string {
    const labels: Record<PromptCategory, string> = {
      LIGHT_FUN: 'Light & Fun',
      INTENTIONS: 'Intentions',
      LIFESTYLE: 'Lifestyle',
      VALUES_BELIEFS: 'Values & Beliefs',
      SOUL_WINDOW: 'Soul Window',
    };
    return labels[category] ?? category;
  }

  /**
   * Get category emoji
   */
  private getCategoryEmoji(category: PromptCategory): string {
    const emojis: Record<PromptCategory, string> = {
      LIGHT_FUN: '🌊',
      INTENTIONS: '🎯',
      LIFESTYLE: '🌍',
      VALUES_BELIEFS: '💭',
      SOUL_WINDOW: '🌟',
    };
    return emojis[category] ?? '❓';
  }
}
