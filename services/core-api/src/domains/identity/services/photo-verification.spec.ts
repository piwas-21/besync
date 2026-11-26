/**
 * Photo verification state: the badge belongs to ONE photo and only counts
 * while that photo is the user's lead photo.
 */

import {
  findLeadPhoto,
  isPhotoVerified,
  leadPhotoOrderBy,
  pickLeadPhoto,
  withDerivedPhotoVerified,
} from './photo-verification';

const photo = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  isPrimary: false,
  order: 0,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  ...extra,
});

describe('pickLeadPhoto', () => {
  it('prefers the flagged primary over a lower order', () => {
    const lead = pickLeadPhoto([
      photo('a', { order: 0 }),
      photo('b', { order: 5, isPrimary: true }),
    ]);

    expect(lead?.id).toBe('b');
  });

  it('falls back to the first photo by order when none is flagged primary', () => {
    const lead = pickLeadPhoto([photo('b', { order: 1 }), photo('a', { order: 0 })]);

    expect(lead?.id).toBe('a');
  });

  it('breaks ties deterministically: oldest first, then id', () => {
    const older = photo('z', { createdAt: new Date('2025-01-01T00:00:00Z') });
    const newer = photo('a');
    expect(pickLeadPhoto([newer, older])?.id).toBe('z');
    expect(pickLeadPhoto([photo('b'), photo('a')])?.id).toBe('a');
  });

  it('does not mutate its input and returns null for no photos', () => {
    const input = [photo('b', { order: 1 }), photo('a', { order: 0 })];
    pickLeadPhoto(input);

    expect(input.map((p) => p.id)).toEqual(['b', 'a']);
    expect(pickLeadPhoto([])).toBeNull();
  });

  it('agrees with the database ordering', () => {
    expect(leadPhotoOrderBy()).toEqual([
      { isPrimary: 'desc' },
      { order: 'asc' },
      { createdAt: 'asc' },
      { id: 'asc' },
    ]);
  });
});

describe('isPhotoVerified', () => {
  it('is true only when the flag is set AND the verified photo is the current lead', () => {
    expect(isPhotoVerified({ photoVerified: true, photoVerifiedPhotoId: 'p1' }, 'p1')).toBe(true);
  });

  it.each([
    ['flag not set', { photoVerified: false, photoVerifiedPhotoId: 'p1' }, 'p1'],
    [
      'no verified photo recorded (pre-migration row)',
      { photoVerified: true, photoVerifiedPhotoId: null },
      'p1',
    ],
    ['a different photo leads now', { photoVerified: true, photoVerifiedPhotoId: 'p1' }, 'p2'],
    ['the user has no photos', { photoVerified: true, photoVerifiedPhotoId: 'p1' }, null],
    ['unknown lead', { photoVerified: true, photoVerifiedPhotoId: 'p1' }, undefined],
    ['empty user', {}, 'p1'],
  ])('is false when %s', (_label, user, leadId) => {
    expect(isPhotoVerified(user, leadId)).toBe(false);
  });
});

describe('stolen-photo scenarios (the badge must not move to another photo)', () => {
  const verifiedUser = { photoVerified: true, photoVerifiedPhotoId: 'mine' };

  it('(a) the verified lead is deleted and a stolen photo becomes the lead: not verified', () => {
    const before = [photo('mine', { order: 0 }), photo('stolen', { order: 1 })];
    expect(isPhotoVerified(verifiedUser, pickLeadPhoto(before)?.id)).toBe(true);

    const afterDelete = before.filter((p) => p.id !== 'mine');

    expect(isPhotoVerified(verifiedUser, pickLeadPhoto(afterDelete)?.id)).toBe(false);
  });

  it('(b) the stolen photo is made primary: not verified even though the flag is still set', () => {
    const swapped = [photo('mine', { order: 0 }), photo('stolen', { order: 1, isPrimary: true })];

    expect(isPhotoVerified(verifiedUser, pickLeadPhoto(swapped)?.id)).toBe(false);
  });

  it('swapping back to the verified photo makes the badge valid again', () => {
    const restored = [photo('mine', { isPrimary: true }), photo('stolen', { order: 1 })];

    expect(isPhotoVerified(verifiedUser, pickLeadPhoto(restored)?.id)).toBe(true);
  });
});

describe('findLeadPhoto / withDerivedPhotoVerified', () => {
  const dbWithLead = (lead: { id: string; url: string } | null) => ({
    photo: { findFirst: jest.fn().mockResolvedValue(lead) },
  });

  it('queries the lead photo with the shared ordering', async () => {
    const db = dbWithLead({ id: 'p1', url: 'https://cdn/p1.jpg' });

    await expect(findLeadPhoto(db as any, 'u1')).resolves.toEqual({
      id: 'p1',
      url: 'https://cdn/p1.jpg',
    });
    expect(db.photo.findFirst).toHaveBeenCalledWith({
      where: { profile: { userId: 'u1' } },
      orderBy: leadPhotoOrderBy(),
      select: { id: true, url: true },
    });
  });

  it('returns the derived flag and hides the internal photo id', async () => {
    const db = dbWithLead({ id: 'p1', url: 'u' });
    const user = { id: 'u1', email: 'a@b.c', photoVerified: true, photoVerifiedPhotoId: 'p1' };

    const out = await withDerivedPhotoVerified(db as any, user);

    expect(out).toEqual({ id: 'u1', email: 'a@b.c', photoVerified: true });
    expect(out).not.toHaveProperty('photoVerifiedPhotoId');
  });

  it('turns a stale flag into false when the lead photo changed', async () => {
    const db = dbWithLead({ id: 'stolen', url: 'u' });
    const user = { id: 'u1', photoVerified: true, photoVerifiedPhotoId: 'mine' };

    const out = await withDerivedPhotoVerified(db as any, user);

    expect(out.photoVerified).toBe(false);
  });

  it('does not touch the database when the flag is not set', async () => {
    const db = dbWithLead(null);

    const out = await withDerivedPhotoVerified(db as any, {
      id: 'u1',
      photoVerified: false,
      photoVerifiedPhotoId: null,
    });

    expect(out.photoVerified).toBe(false);
    expect(db.photo.findFirst).not.toHaveBeenCalled();
  });

  it('is false for a verified user who has no photos left', async () => {
    const db = dbWithLead(null);

    const out = await withDerivedPhotoVerified(db as any, {
      id: 'u1',
      photoVerified: true,
      photoVerifiedPhotoId: 'gone',
    });

    expect(out.photoVerified).toBe(false);
  });
});
