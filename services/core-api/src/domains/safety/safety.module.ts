/**
 * Safety Domain Module
 * 
 * Handles: Reports, Content Moderation, Bans, AI Safety
 */

import { Module } from '@nestjs/common';
import { ReportController } from './controllers/report.controller';
import { ModerationController } from './controllers/moderation.controller';
import { ReportService } from './services/report.service';
import { ModerationService } from './services/moderation.service';
import { BanService } from './services/ban.service';

@Module({
  controllers: [ReportController, ModerationController],
  providers: [ReportService, ModerationService, BanService],
  exports: [ReportService, ModerationService, BanService],
})
export class SafetyModule {}
