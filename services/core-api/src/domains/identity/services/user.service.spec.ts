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
    service = new UserService(prisma, { revokeAllSessions: jest.fn() } as any);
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

describe('UserService.softDelete', () => {
  let prisma: any;
  let authService: { revokeAllSessions: jest.Mock };
  let service: UserService;

  beforeEach(() => {
    prisma = { user: { update: jest.fn().mockResolvedValue({}) }, photo: { findFirst: jest.fn() } };
    authService = { revokeAllSessions: jest.fn().mockResolvedValue(undefined) };
    service = new UserService(prisma, authService as any);
  });

  it('marks the account DELETED and revokes every session (tokens + sockets) in ONE transaction', async () => {
    const deleteUpdate = Promise.resolve({});
    prisma.user.update.mockReturnValue(deleteUpdate);

    await service.softDelete('u1');

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { deletedAt: expect.any(Date), accountStatus: 'DELETED' },
    });
    // the status update runs inside revokeAllSessions' transaction
    expect(authService.revokeAllSessions).toHaveBeenCalledWith('u1', [deleteUpdate]);
  });

  it('fails the deletion when the revoke fails', async () => {
    authService.revokeAllSessions.mockRejectedValue(new Error('tx failed'));

    await expect(service.softDelete('u1')).rejects.toThrow('tx failed');
  });
});
