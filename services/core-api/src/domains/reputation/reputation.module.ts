/**
 * Reputation Domain Module
 * 
 * Handles: Karma Score, Badges, Reviews, Trust metrics
 * Digital Renaissance Features: Reputation Protocol (Gentleman/Lady Badge)
 */

import { Module } from '@nestjs/common';
import { ReputationController } from './controllers/reputation.controller';
import { ReputationService } from './services/reputation.service';
import { KarmaService } from './services/karma.service';
import { BadgeService } from './services/badge.service';

@Module({
  controllers: [ReputationController],
  providers: [ReputationService, KarmaService, BadgeService],
  exports: [ReputationService, KarmaService, BadgeService],
})
export class ReputationModule {}
