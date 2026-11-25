/**
 * Subscription Domain Module
 *
 * Handles: Premium passes (Apple IAP / Google Play via RevenueCat), Flex pause, webhooks.
 */

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { IdentityModule } from '../identity/identity.module';
import { SubscriptionController } from './controllers/subscription.controller';
import { RevenueCatWebhookController } from './controllers/revenuecat-webhook.controller';
import { RevenueCatWebhookGuard } from './guards/revenuecat-webhook.guard';
import { EntitlementService } from './services/entitlement.service';
import { RevenueCatClient } from './services/revenuecat.client';
import { RevenueCatWebhookService } from './services/revenuecat-webhook.service';
import { SubscriptionService } from './services/subscription.service';

@Module({
  imports: [PrismaModule, ConfigModule, IdentityModule],
  controllers: [SubscriptionController, RevenueCatWebhookController],
  providers: [
    SubscriptionService,
    EntitlementService,
    RevenueCatClient,
    RevenueCatWebhookService,
    RevenueCatWebhookGuard,
  ],
  exports: [SubscriptionService],
})
export class SubscriptionModule {}
