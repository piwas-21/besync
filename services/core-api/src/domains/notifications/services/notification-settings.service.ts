/**
 * Notification settings: device tokens and per-type preferences.
 *
 * @module Notifications
 */

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  NotificationPreferencesResponse,
  RegisterDeviceDto,
  UpdateNotificationPreferencesDto,
} from '../dto/notifications.dto';

@Injectable()
export class NotificationSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Register (or refresh) a device. The token is unique: if it was registered
   * by another account on this phone it moves to the current user.
   */
  async registerDevice(userId: string, dto: RegisterDeviceDto): Promise<{ registered: true }> {
    await this.prisma.deviceToken.upsert({
      where: { token: dto.token },
      update: { userId, platform: dto.platform, lastSeenAt: new Date() },
      create: { userId, token: dto.token, platform: dto.platform },
    });
    return { registered: true };
  }

  /** Remove a token, only if it belongs to the caller. Idempotent. */
  async removeDevice(userId: string, token: string): Promise<void> {
    await this.prisma.deviceToken.deleteMany({ where: { token, userId } });
  }

  /** No row yet means every type is on. */
  async getPreferences(userId: string): Promise<NotificationPreferencesResponse> {
    const row = await this.prisma.notificationPreference.findUnique({
      where: { userId },
      select: { newMatch: true, newMessage: true },
    });
    return { newMatch: row?.newMatch ?? true, newMessage: row?.newMessage ?? true };
  }

  async updatePreferences(
    userId: string,
    dto: UpdateNotificationPreferencesDto,
  ): Promise<NotificationPreferencesResponse> {
    const changes = {
      ...(dto.newMatch !== undefined && { newMatch: dto.newMatch }),
      ...(dto.newMessage !== undefined && { newMessage: dto.newMessage }),
    };
    const row = await this.prisma.notificationPreference.upsert({
      where: { userId },
      update: changes,
      create: { userId, newMatch: dto.newMatch ?? true, newMessage: dto.newMessage ?? true },
      select: { newMatch: true, newMessage: true },
    });
    return { newMatch: row.newMatch, newMessage: row.newMessage };
  }
}
