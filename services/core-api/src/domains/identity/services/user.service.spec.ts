/**
 * User Service - verified state read path
 */

import { NotFoundException } from '@nestjs/common';
import { UserService } from './user.service';

describe('UserService.findById', () => {
  const stored = {
    id: 'u1',
    email: 'a@b.c',
    passwordHash: 'secret',
    photoVerified: true,
    photoVerifiedPhotoId: 'photo-1',
    profile: { displayName: 'A' },
  };
  let prisma: any;
  let service: UserService;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(stored) },
      photo: { findFirst: jest.fn() },
    };
    service = new UserService(prisma);
  });

  it('derives photoVerified from the lead photo and hides internals', async () => {
    prisma.photo.findFirst.mockResolvedValue({ id: 'photo-1', url: 'u' });

    const user: any = await service.findById('u1');

    expect(user.photoVerified).toBe(true);
    expect(user).not.toHaveProperty('passwordHash');
    expect(user).not.toHaveProperty('photoVerifiedPhotoId');
  });

  it('reads false when the verified photo is no longer the lead', async () => {
    prisma.photo.findFirst.mockResolvedValue({ id: 'stolen', url: 'u' });

    const user: any = await service.findById('u1');

    expect(user.photoVerified).toBe(false);
  });

  it('404s for an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.findById('nope')).rejects.toThrow(NotFoundException);
  });
});

describe('UserService', () => {
  it('has no deletion method: account deletion must go through GdprService (re-auth required)', () => {
    expect(
      (UserService.prototype as unknown as Record<string, unknown>).softDelete
    ).toBeUndefined();
  });
});
