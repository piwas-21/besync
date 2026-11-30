/**
 * Read receipts (T-121 D4)
 *
 * One setting per user, default on. Off means "you neither send nor see them": a receipt exists
 * for a sender only when BOTH people have it on. `isRead` stays stored (it is the reader's own
 * state); the API masks it for the sender.
 *
 * @module Communication/Chat
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { ChatSettingsDto } from '../dto';

@Injectable()
export class ReadReceiptsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings(userId: string): Promise<ChatSettingsDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { readReceipts: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return { readReceipts: user.readReceipts };
  }

  async updateSettings(userId: string, readReceipts: boolean): Promise<ChatSettingsDto> {
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId },
      data: { readReceipts },
    });
    if (count === 0) throw new NotFoundException('User not found');
    return { readReceipts };
  }

  /** The users among `userIds` that have read receipts switched off. */
  async usersWithReceiptsOff(userIds: string[]): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds }, readReceipts: false },
      select: { id: true },
    });
    return new Set(users.map((u) => u.id));
  }

  /** True when both users have read receipts on. */
  async bothOn(userA: string, userB: string): Promise<boolean> {
    return (await this.usersWithReceiptsOff([userA, userB])).size === 0;
  }
}
