/**
 * Photo verification state
 *
 * A selfie verification is a statement about one photo: "this face matched the
 * lead photo". It is stored as User.photoVerified + User.photoVerifiedPhotoId
 * and is only valid while that photo is still the user's lead photo.
 *
 *   verified = photoVerified && photoVerifiedPhotoId === id of the current lead photo
 *
 * The lead photo is the primary photo, or the first photo by order when none is
 * flagged primary. EVERY place that exposes the verified state must derive it
 * through this module (never read User.photoVerified directly), so a swapped,
 * deleted or reordered primary can never keep a badge it did not earn.
 *
 * @module Identity/PhotoVerification
 */

import { PrismaService } from '../../../common/prisma/prisma.service';
import { asPromise } from '../../../common/async/as-promise';
import { byCodeUnit } from '../../../common/ordering/code-unit-order';

type PhotoDb = Pick<PrismaService, 'photo'>;

export interface LeadPhotoCandidate {
  id: string;
  isPrimary: boolean;
  order: number;
  createdAt?: Date;
}

/** Prisma ordering that puts the lead photo first (deterministic: ties end on id). */
export function leadPhotoOrderBy() {
  return [
    { isPrimary: 'desc' as const },
    { order: 'asc' as const },
    { createdAt: 'asc' as const },
    { id: 'asc' as const },
  ];
}

/** In-memory twin of {@link leadPhotoOrderBy}: the lead photo of an already loaded list. */
export function pickLeadPhoto<T extends LeadPhotoCandidate>(photos: readonly T[]): T | null {
  const sorted = [...photos].sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    if (a.order !== b.order) return a.order - b.order;
    const byCreated = (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0);
    if (byCreated !== 0) return byCreated;
    return byCodeUnit(a.id, b.id);
  });
  return sorted[0] ?? null;
}

/** The derived verified state. */
export function isPhotoVerified(
  user: { photoVerified?: boolean | null; photoVerifiedPhotoId?: string | null },
  leadPhotoId: string | null | undefined
): boolean {
  return (
    user.photoVerified === true &&
    !!user.photoVerifiedPhotoId &&
    user.photoVerifiedPhotoId === leadPhotoId
  );
}

/** The user's current lead photo straight from the database, or null if they have no photos. */
export function findLeadPhoto(
  db: PhotoDb,
  userId: string
): Promise<{ id: string; url: string } | null> {
  return asPromise(() =>
    db.photo.findFirst({
      where: { profile: { userId } },
      orderBy: leadPhotoOrderBy(),
      select: { id: true, url: true },
    })
  );
}

/**
 * A user row as it is sent to clients: photoVerified is the derived value and
 * the internal photoVerifiedPhotoId is not exposed. Costs one query only when
 * the stored flag is set.
 */
export async function withDerivedPhotoVerified<
  T extends { id: string; photoVerified?: boolean | null; photoVerifiedPhotoId?: string | null },
>(db: PhotoDb, user: T): Promise<Omit<T, 'photoVerifiedPhotoId'>> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { photoVerifiedPhotoId, ...rest } = user;
  if (!user.photoVerified) {
    return rest;
  }
  const lead = await findLeadPhoto(db, user.id);
  return { ...rest, photoVerified: isPhotoVerified(user, lead?.id) };
}
