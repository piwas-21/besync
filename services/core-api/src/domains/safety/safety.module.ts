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
import { AdminGuard } from './guards/admin.guard';

@Module({
  imports: [PrismaModule, IdentityModule],
  controllers: [SafetyController],
  providers: [SafetyService, AdminGuard],
  exports: [SafetyService],
})
export class SafetyModule {}
