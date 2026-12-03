/** Shapes, the Prisma select and the row type behind ReceivedLikesService (T-119 / T-221). */

export interface LikeTarget {
  type: string;
  id: string | null;
}

export interface ReceivedLikesSummary {
  count: number;
  identityVisible: boolean;
  items: { target: LikeTarget | null }[];
  /** True when `count` is more than the `items` returned (the list is cut at the cap). */
  truncated: boolean;
}

export interface ReceivedLiker {
  id: string;
  displayName: string;
  age: number;
  photoUrl: string | null;
  verified: boolean;
}

/** One received like as the one-at-a-time view shows it (T-221). */
export interface NextReceivedLike {
  id: string;
  fromUserId: string;
  createdAt: Date;
  expiresAt: Date;
  target: LikeTarget | null;
  note: string | null;
  liker: ReceivedLiker;
}

export interface NextReceivedLikeResult {
  /** `null` when nobody is waiting. */
  like: NextReceivedLike | null;
  /** Everybody waiting, including `like` (the "3 people liked you" counter). */
  count: number;
}

/** What a received like needs: ids, target, comment and the sender's public card parts. */
export const LIKE_SELECT = {
  id: true,
  fromUserId: true,
  createdAt: true,
  expiresAt: true,
  targetType: true,
  targetId: true,
  note: true,
  fromUser: {
    select: {
      photoVerified: true,
      photoVerifiedPhotoId: true,
      soulIdVerified: true,
      profile: {
        select: {
          displayName: true,
          dateOfBirth: true,
          photos: {
            orderBy: { order: 'asc' as const },
            select: { id: true, url: true, isPrimary: true, order: true, createdAt: true },
          },
        },
      },
    },
  },
} as const;

export interface LikerRow {
  fromUserId: string;
  fromUser: {
    photoVerified: boolean;
    photoVerifiedPhotoId: string | null;
    soulIdVerified: boolean;
    profile: {
      displayName: string;
      dateOfBirth: Date;
      photos: readonly {
        id: string;
        url: string;
        isPrimary: boolean;
        order: number;
        createdAt: Date;
      }[];
    } | null;
  } | null;
}
