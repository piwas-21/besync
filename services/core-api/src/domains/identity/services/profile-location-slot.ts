/**
 * Distance probing guard (T-126), as a function so ProfileService stays small.
 */

import { HttpException, HttpStatus } from '@nestjs/common';
import { snapToDistanceGrid } from '../../../common/geo/distance';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import {
  LOCATION_RATE_LIMITED,
  PROFILE_LOCATION_RATE_LIMIT,
} from '../constants/profile-rate-limits';
import { UpdateProfileDto } from '../dto/update-profile.dto';

/**
 * Moving your own position and reading `distanceKm` of a target trilaterates them. Counts one
 * slot of {@link PROFILE_LOCATION_RATE_LIMIT} only when the request carries a coordinate AND the
 * new position, snapped to the distance grid, differs from the stored snapped position. Over the
 * limit: 429 with code LOCATION_RATE_LIMITED. Returns the slot (to refund when the write fails),
 * or null when nothing was counted.
 */
export async function consumeLocationSlot(
  windows: SlidingWindowService,
  userId: string,
  existing: { latitude: number | null; longitude: number | null },
  dto: UpdateProfileDto
): Promise<{ key: string; token: string } | null> {
  if (dto.latitude === undefined && dto.longitude === undefined) return null;
  const snap = (value: number | null | undefined) =>
    typeof value === 'number' ? snapToDistanceGrid(value) : null;
  const changed =
    snap(dto.latitude ?? existing.latitude) !== snap(existing.latitude) ||
    snap(dto.longitude ?? existing.longitude) !== snap(existing.longitude);
  if (!changed) return null;

  const { name, limit, ttl } = PROFILE_LOCATION_RATE_LIMIT;
  const key = `${name}:user:${userId}`;
  const result = await windows.tryConsume(key, limit, ttl);
  if (!result.allowed) {
    throw new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        error: 'Too Many Requests',
        message: 'You changed your location too often. Try again later.',
        code: LOCATION_RATE_LIMITED,
        retryAfterSeconds: Math.ceil(result.retryAfterMs / 1000),
      },
      HttpStatus.TOO_MANY_REQUESTS
    );
  }
  return { key, token: result.token as string };
}
