/**
 * Profile update write path (T-206), as a function so ProfileService stays small.
 */

import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { UpdateProfileDto } from '../dto/update-profile.dto';
import { resolveFavoriteInterest } from './profile-update-data';

/**
 * Writes the update. The favorite interest depends on the stored interests (T-206), so a request
 * that touches either runs in one transaction that locks the profile row first (FOR UPDATE),
 * re-reads the stored interests and favorite, resolves the favorite and writes. Two concurrent
 * requests (one removing an interest, one choosing it as favorite) then serialize and the
 * favorite can never end up outside the interests. Other requests write directly.
 */
export async function writeProfile(
  prisma: PrismaService,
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
    return prisma.profile.update({ where: { userId }, data: updateData, include });
  }
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "profiles" WHERE "user_id" = ${userId}::uuid FOR UPDATE`;
    const locked = await tx.profile.findUnique({
      where: { userId },
      select: { interests: true, favoriteInterest: true },
    });
    if (!locked) throw new NotFoundException('Profile not found');
    const favoriteInterest = resolveFavoriteInterest(locked, dto);
    const data = favoriteInterest === undefined ? updateData : { ...updateData, favoriteInterest };
    return tx.profile.update({ where: { userId }, data, include });
  });
}
