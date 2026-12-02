/**
 * T-126: own-position changes on PATCH /profiles/me are rate limited (20 / 24 h per user)
 * against distance probing. Uses the real SlidingWindowService with its in-memory fallback
 * (Redis not connected), the same limiter the UserRateLimit guard uses.
 */

import { HttpException } from '@nestjs/common';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import {
  LOCATION_RATE_LIMITED,
  PROFILE_LOCATION_RATE_LIMIT,
} from '../constants/profile-rate-limits';
import { ProfileService } from './profile.service';

const USER = 'user-1';
const OTHER = 'user-2';

function createService() {
  const prisma = {
    profile: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'p1',
        userId: USER,
        latitude: 52.3676,
        longitude: 4.9041,
        dateOfBirth: new Date('1995-05-15'),
      }),
      update: jest.fn().mockResolvedValue({ id: 'p1', dateOfBirth: new Date('1995-05-15') }),
    },
  };
  const windows = new SlidingWindowService({ isConnected: () => false } as never);
  const service = new ProfileService(prisma as never, {} as never, windows);
  return { prisma, windows, service };
}

/** A position that is a new ~1 km grid cell for every n. */
const move = (n: number) => ({ latitude: 40 + n * 0.05, longitude: 10 });

describe('ProfileService own position rate limit (T-126)', () => {
  let h: ReturnType<typeof createService>;

  beforeEach(() => {
    h = createService();
  });

  it('is 20 changes per rolling 24 hours (constant, no env var)', () => {
    expect(PROFILE_LOCATION_RATE_LIMIT).toMatchObject({
      limit: 20,
      ttl: 24 * 60 * 60 * 1000,
    });
  });

  it('does not count an unchanged position (same point, or the same ~1 km grid cell)', async () => {
    const spy = jest.spyOn(h.windows, 'tryConsume');

    await h.service.update(USER, { latitude: 52.3676, longitude: 4.9041 } as never);
    await h.service.update(USER, { latitude: 52.3681, longitude: 4.9044 } as never); // same cell
    await h.service.update(USER, { latitude: 52.3676 } as never);

    expect(spy).not.toHaveBeenCalled();
    expect(h.prisma.profile.update).toHaveBeenCalledTimes(3);
  });

  it('does not count other profile edits, however many', async () => {
    const spy = jest.spyOn(h.windows, 'tryConsume');

    for (let i = 0; i < 30; i++) {
      await h.service.update(USER, { bio: `bio ${i}` } as never);
    }

    expect(spy).not.toHaveBeenCalled();
    expect(h.prisma.profile.update).toHaveBeenCalledTimes(30);
  });

  it('counts a changed position (one coordinate alone is enough)', async () => {
    const spy = jest.spyOn(h.windows, 'tryConsume');

    await h.service.update(USER, { latitude: 53.5 } as never);
    await h.service.update(USER, { longitude: 6.2 } as never);

    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenCalledWith(
      `profile-location:user:${USER}`,
      PROFILE_LOCATION_RATE_LIMIT.limit,
      PROFILE_LOCATION_RATE_LIMIT.ttl
    );
  });

  it('allows 20 changes; the 21st is a 429 LOCATION_RATE_LIMITED and writes NOTHING', async () => {
    for (let i = 1; i <= 20; i++) {
      await h.service.update(USER, move(i) as never);
    }
    expect(h.prisma.profile.update).toHaveBeenCalledTimes(20);

    const refused = h.service.update(USER, { ...move(21), bio: 'new bio' } as never);

    await expect(refused).rejects.toBeInstanceOf(HttpException);
    await refused.catch((error: HttpException) => {
      expect(error.getStatus()).toBe(429);
      expect(error.getResponse()).toMatchObject({ code: LOCATION_RATE_LIMITED });
    });
    expect(h.prisma.profile.update).toHaveBeenCalledTimes(20); // no partial update (bio too)
  });

  it('still allows other edits and unchanged positions once the limit is used up', async () => {
    for (let i = 1; i <= 20; i++) {
      await h.service.update(USER, move(i) as never);
    }

    await h.service.update(USER, { bio: 'still fine' } as never);

    expect(h.prisma.profile.update).toHaveBeenCalledTimes(21);
  });

  it('is per user: one user using the limit does not affect another', async () => {
    for (let i = 1; i <= 20; i++) {
      await h.service.update(USER, move(i) as never);
    }
    await expect(h.service.update(USER, move(21) as never)).rejects.toBeInstanceOf(HttpException);

    h.prisma.profile.findUnique.mockResolvedValue({
      id: 'p2',
      userId: OTHER,
      latitude: 52.3676,
      longitude: 4.9041,
      dateOfBirth: new Date('1995-05-15'),
    });
    await expect(h.service.update(OTHER, move(1) as never)).resolves.toBeDefined();
  });

  it('gives the slot back when the write fails, and counts a first position (none stored)', async () => {
    for (let i = 1; i <= 19; i++) {
      await h.service.update(USER, move(i) as never);
    }
    h.prisma.profile.update.mockRejectedValueOnce(new Error('db down'));
    await expect(h.service.update(USER, move(20) as never)).rejects.toThrow('db down');

    // 19 counted + the failed one refunded: the 20th succeeds, the 21st is refused
    await h.service.update(USER, move(20) as never);
    await expect(h.service.update(USER, move(21) as never)).rejects.toBeInstanceOf(HttpException);

    h.prisma.profile.findUnique.mockResolvedValue({ id: 'p1', userId: 'user-3', latitude: null });
    const spy = jest.spyOn(h.windows, 'tryConsume');
    await h.service.update('user-3', { latitude: 1, longitude: 2 } as never);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
