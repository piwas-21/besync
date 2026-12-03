import { toLiker, toReceivedLike, toTarget } from './received-likes.mapper';
import type { LikerRow } from './received-likes.types';

describe('received-likes.mapper', () => {
  it('toTarget is null without a type', () => {
    expect(toTarget(null, 'x')).toBeNull();
    expect(toTarget('photo', null)).toEqual({ type: 'photo', id: null });
  });

  it('toLiker is null when the sender has no profile', () => {
    const row: LikerRow = { fromUserId: 'u', fromUser: null };
    expect(toLiker(row, new Date())).toBeNull();
    expect(
      toLiker(
        {
          fromUserId: 'u',
          fromUser: {
            photoVerified: false,
            photoVerifiedPhotoId: null,
            soulIdVerified: false,
            profile: null,
          },
        },
        new Date()
      )
    ).toBeNull();
  });

  it('toLiker builds the public card with age, lead photo and verification', () => {
    const now = new Date('2026-06-01T00:00:00Z');
    const liker = toLiker(
      {
        fromUserId: 'u1',
        fromUser: {
          photoVerified: false,
          photoVerifiedPhotoId: null,
          soulIdVerified: true,
          profile: {
            displayName: 'Ada',
            dateOfBirth: new Date('2000-01-01T00:00:00Z'),
            photos: [{ id: 'p1', url: 'http://p1', isPrimary: true, order: 0, createdAt: now }],
          },
        },
      },
      now
    );
    expect(liker).toEqual({
      id: 'u1',
      displayName: 'Ada',
      age: 26,
      photoUrl: 'http://p1',
      verified: true,
    });
  });

  it('toReceivedLike maps the row and its target', () => {
    const at = new Date();
    const liker = { id: 'u', displayName: 'A', age: 30, photoUrl: null, verified: false };
    expect(
      toReceivedLike(
        {
          id: 'l1',
          fromUserId: 'u',
          createdAt: at,
          expiresAt: at,
          targetType: 'prompt',
          targetId: 'pid',
          note: 'hi',
        },
        liker
      )
    ).toEqual({
      id: 'l1',
      fromUserId: 'u',
      createdAt: at,
      expiresAt: at,
      target: { type: 'prompt', id: 'pid' },
      note: 'hi',
      liker,
    });
  });
});
