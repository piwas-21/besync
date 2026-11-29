/**
 * ProfilePauseService (T-075): state, idempotent toggle, unknown user.
 */

import { NotFoundException } from '@nestjs/common';
import { ProfilePauseService } from './profile-pause.service';

const USER = 'user-1';
const PAUSED_AT = new Date('2026-11-29T10:00:00Z');

function createPrisma() {
  return {
    user: { findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
}

describe('ProfilePauseService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: ProfilePauseService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new ProfilePauseService(prisma as never);
  });

  it('get reports a visible profile', async () => {
    prisma.user.findUnique.mockResolvedValue({ profilePausedAt: null });
    await expect(service.get(USER)).resolves.toEqual({ paused: false, pausedAt: null });
  });

  it('get reports a paused profile with its timestamp', async () => {
    prisma.user.findUnique.mockResolvedValue({ profilePausedAt: PAUSED_AT });
    await expect(service.get(USER)).resolves.toEqual({ paused: true, pausedAt: PAUSED_AT });
  });

  it('get throws 404 for an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.get(USER)).rejects.toThrow(NotFoundException);
  });

  it('pausing only writes while not yet paused (the original timestamp survives repeats)', async () => {
    prisma.user.findUnique.mockResolvedValue({ profilePausedAt: PAUSED_AT });

    const result = await service.set(USER, true);

    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: USER, profilePausedAt: null },
      data: { profilePausedAt: expect.any(Date) },
    });
    expect(result).toEqual({ paused: true, pausedAt: PAUSED_AT });
  });

  it('resuming only writes while paused and is a no-op otherwise', async () => {
    prisma.user.updateMany.mockResolvedValue({ count: 0 });
    prisma.user.findUnique.mockResolvedValue({ profilePausedAt: null });

    const result = await service.set(USER, false);

    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: USER, profilePausedAt: { not: null } },
      data: { profilePausedAt: null },
    });
    expect(result).toEqual({ paused: false, pausedAt: null });
  });

  it('set throws 404 for an unknown user', async () => {
    prisma.user.updateMany.mockResolvedValue({ count: 0 });
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.set(USER, true)).rejects.toThrow(NotFoundException);
  });
});
