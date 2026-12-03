/** Pure mappers from received-like rows to their API shapes (T-221). */

import { calculateAge } from '../../identity/dto/public-profile.dto';
import { isPhotoVerified, pickLeadPhoto } from '../../identity/services/photo-verification';
import type { LikeTarget, LikerRow, ReceivedLiker } from './received-likes.types';

export const toTarget = (type: string | null, id: string | null): LikeTarget | null =>
  type ? { type, id } : null;

/** The liker's public card, or null when the sender has no profile row (nothing to show). */
export function toLiker(l: LikerRow, now: Date): ReceivedLiker | null {
  const profile = l.fromUser?.profile;
  if (!l.fromUser || !profile) return null;
  const lead = pickLeadPhoto(profile.photos);
  return {
    id: l.fromUserId,
    displayName: profile.displayName,
    age: calculateAge(profile.dateOfBirth, now),
    photoUrl: lead?.url ?? null,
    verified: isPhotoVerified(l.fromUser, lead?.id) || l.fromUser.soulIdVerified === true,
  };
}

interface LikeRowBase {
  id: string;
  fromUserId: string;
  createdAt: Date;
  expiresAt: Date;
  targetType: string | null;
  targetId: string | null;
  note: string | null;
}

/** One received like in the shape both the list and the stream return. */
export function toReceivedLike(row: LikeRowBase, liker: ReceivedLiker) {
  return {
    id: row.id,
    fromUserId: row.fromUserId,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    target: toTarget(row.targetType, row.targetId),
    note: row.note,
    liker,
  };
}
