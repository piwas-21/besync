/**
 * Subscription Domain Module
 * 
 * Handles: Premium packages, Flex Premium (Freeze), Payments
 * Core Promises: Opt-In Auto-Renewal, Flex Premium
 */

import { Module } from '@nestjs/common';
import { SubscriptionController } from './controllers/subscription.controller';
import { FreezeController } from './controllers/freeze.controller';
import { SubscriptionService } from './services/subscription.service';
import { FreezeService } from './services/freeze.service';
import { PaymentService } from './services/payment.service';

@Module({
  controllers: [SubscriptionController, FreezeController],
  providers: [SubscriptionService, FreezeService, PaymentService],
  exports: [SubscriptionService, FreezeService, PaymentService],
})
export class SubscriptionModule {}
