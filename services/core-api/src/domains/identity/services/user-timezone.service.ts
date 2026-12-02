/**
 * User timezone (T-197). The app sends the device's IANA zone after sign-in; it decides where
 * the user's "today" starts for the daily like allowance.
 *
 * Abuse guard: moving the zone moves midnight, so changing it to restart the day is limited.
 * The first set (nothing stored yet) is always accepted; after that a different zone is
 * accepted at most once per 24 h (`timezoneUpdatedAt`). Anything else is ignored with the
 * stored zone returned (a 200, so a client never loops on it). The accept is one conditional
 * UPDATE, so two parallel requests cannot both pass the window.
 */

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { canonicalTimeZone } from '../../../common/time/user-day';
import { TIMEZONE_CHANGE_WINDOW_MS, type TimezoneState } from '../dto/user-timezone.dto';

export const TIMEZONE_INVALID = 'TIMEZONE_INVALID';

@Injectable()
export class UserTimezoneService {
  constructor(private readonly prisma: PrismaService) {}

  async set(userId: string, raw: string): Promise<TimezoneState> {
    const timezone = canonicalTimeZone(raw);
    if (!timezone) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Unknown timezone',
        code: TIMEZONE_INVALID,
      });
    }

    const stored = await this.read(userId);
    if (stored.timezone === timezone) return { timezone, changed: false };

    const now = new Date();
    const windowStart = new Date(now.getTime() - TIMEZONE_CHANGE_WINDOW_MS);
    const { count } = await this.prisma.user.updateMany({
      where: {
        id: userId,
        // first set, or the last accepted change is more than 24 h old
        OR: [
          { timezone: null },
          { timezoneUpdatedAt: null },
          { timezoneUpdatedAt: { lte: windowStart } },
        ],
      },
      data: { timezone, timezoneUpdatedAt: now },
    });
    if (count > 0) return { timezone, changed: true };

    // Ignored (changed too recently, or lost a race): report what is stored
    return { timezone: (await this.read(userId)).timezone, changed: false };
  }

  private async read(userId: string): Promise<{ timezone: string | null }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return { timezone: user.timezone };
  }
}
