/**
 * Safety Domain Module
 *
 * Handles: Blocking, Reporting, Admin moderation queue
 */

import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { IdentityModule } from '../identity/identity.module';
import { SafetyController } from './controllers/safety.controller';
import { SafetyService } from './services/safety.service';
import { SafetyEventsService } from './services/safety-events.service';
import { AdminGuard } from './guards/admin.guard';
import { UserThrottlerGuard } from './guards/user-throttler.guard';

@Module({
  imports: [PrismaModule, IdentityModule],
  controllers: [SafetyController],
  providers: [SafetyService, SafetyEventsService, AdminGuard, UserThrottlerGuard],
  exports: [SafetyService, SafetyEventsService],
})
export class SafetyModule {}
