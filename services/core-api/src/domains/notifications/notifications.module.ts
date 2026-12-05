/**
 * Notifications Domain Module
 *
 * Expo push: device tokens, per-type preferences, NEW_MATCH / NEW_MESSAGE pushes.
 *
 * @Global so the Connection and Communication domains can inject
 * NotificationsService without each importing this module.
 */

import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Expo } from 'expo-server-sdk';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { IdentityModule } from '../identity/identity.module';
import { NotificationsController } from './controllers/notifications.controller';
import { DeviceTokenCleanupJob } from './jobs/device-token-cleanup.job';
import { QuietReminderJob } from './jobs/quiet-reminder.job';
import { NotificationSettingsService } from './services/notification-settings.service';
import { EXPO_PUSH_CLIENT, NotificationsService } from './services/notifications.service';

@Global()
@Module({
  imports: [PrismaModule, IdentityModule],
  controllers: [NotificationsController],
  providers: [
    NotificationSettingsService,
    NotificationsService,
    DeviceTokenCleanupJob,
    QuietReminderJob,
    {
      provide: EXPO_PUSH_CLIENT,
      inject: [ConfigService],
      // EXPO_ACCESS_TOKEN is optional (only needed if "enhanced push security" is on in Expo).
      useFactory: (config: ConfigService) =>
        new Expo({ accessToken: config.get<string>('EXPO_ACCESS_TOKEN') || undefined }),
    },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
