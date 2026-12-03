/**
 * Soul Verification: persistence of the verified state and Rekognition client setup.
 *
 * @module SoulVerificationService
 */

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RekognitionClient } from '@aws-sdk/client-rekognition';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { findLeadPhoto, withDerivedPhotoVerified } from './photo-verification';
import { UserVerificationState } from './soul-verification.types';

export function createRekognitionClient(configService: ConfigService): RekognitionClient {
  const accessKeyId = configService.get<string>('AWS_ACCESS_KEY_ID', '');
  const secretAccessKey = configService.get<string>('AWS_SECRET_ACCESS_KEY', '');

  return new RekognitionClient({
    region: configService.get<string>('AWS_REGION', 'eu-central-1'),
    // Without explicit keys the SDK falls back to its default chain (IAM role, ...)
    ...(accessKeyId && secretAccessKey ? { credentials: { accessKeyId, secretAccessKey } } : {}),
  });
}

/** The bypass needs VERIFICATION_DEV_AUTO_APPROVE=true and is never honoured in production. */
export function isDevAutoApproveEnabled(configService: ConfigService, logger: Logger): boolean {
  const flag = configService.get<string>('VERIFICATION_DEV_AUTO_APPROVE');
  if (String(flag).toLowerCase() !== 'true') return false;
  if (process.env.NODE_ENV === 'production') {
    logger.error('VERIFICATION_DEV_AUTO_APPROVE ignored: NODE_ENV is production');
    return false;
  }
  return true;
}

/**
 * Persist a positive selfie verification for ONE photo: photoVerified=true and
 * photoVerifiedPhotoId=<that photo>, but only if it is still the user's lead
 * photo, checked in the same transaction as the write. Returns false (and
 * writes nothing) when the lead changed in the meantime. Even if a swap lands
 * between check and write, reads derive the state from the stored photo id
 * (see photo-verification.ts), so the badge cannot attach to the new photo.
 */
export async function persistVerifiedPhoto(
  prisma: PrismaService,
  userId: string,
  comparedPhotoId: string
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const lead = await findLeadPhoto(tx, userId);
    if (lead?.id !== comparedPhotoId) {
      return false;
    }
    await tx.user.update({
      where: { id: userId },
      data: { photoVerified: true, photoVerifiedPhotoId: comparedPhotoId },
    });
    return true;
  });
}

/** The user's real verification state: photoVerified is derived (bound to the lead photo). */
export async function loadUserVerificationState(
  prisma: PrismaService,
  userId: string
): Promise<UserVerificationState> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      photoVerified: true,
      photoVerifiedPhotoId: true,
      soulIdVerified: true,
      phoneVerified: true,
    },
  });
  if (!user) {
    return { photoVerified: false, soulIdVerified: false, phoneVerified: false };
  }
  const { photoVerified } = await withDerivedPhotoVerified(prisma, user);
  return {
    photoVerified: photoVerified ?? false,
    soulIdVerified: user.soulIdVerified ?? false,
    phoneVerified: user.phoneVerified ?? false,
  };
}
