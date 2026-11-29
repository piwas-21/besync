/**
 * Profile pause (T-075). A paused profile is left out of every discovery feed, cannot receive a
 * NEW like or Sync Signal and is not viewable by people it is not matched with. Matches, chats,
 * Vault and date plans are untouched. The flag lives on the user row (`profilePausedAt`).
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import type { ProfilePauseState } from '../dto/profile-pause.dto';

const toState = (profilePausedAt: Date | null): ProfilePauseState => ({
  paused: profilePausedAt !== null,
  pausedAt: profilePausedAt,
});

@Injectable()
export class ProfilePauseService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<ProfilePauseState> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { profilePausedAt: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return toState(user.profilePausedAt);
  }

  /**
   * Idempotent: pausing an already paused profile keeps the original `pausedAt`, resuming a
   * visible one changes nothing. The conditional write means two parallel calls cannot
   * overwrite each other's timestamp.
   */
  async set(userId: string, paused: boolean): Promise<ProfilePauseState> {
    if (paused) {
      await this.prisma.user.updateMany({
        where: { id: userId, profilePausedAt: null },
        data: { profilePausedAt: new Date() },
      });
    } else {
      await this.prisma.user.updateMany({
        where: { id: userId, profilePausedAt: { not: null } },
        data: { profilePausedAt: null },
      });
    }
    return this.get(userId);
  }
}
