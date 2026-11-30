/**
 * Communication Domain Module
 *
 * Handles: Real-time Chat, Slot System, Digital Entropy, Notifications
 *
 * Features:
 * - WebSocket gateway for real-time messaging
 * - JWT authentication on WS connection
 * - Typing indicators and read receipts
 * - 24-hour Digital Entropy (message expiration)
 * - Date planner (T-071): shared evenings, date plans, check-ins
 */

import { Module } from '@nestjs/common';

import { PrismaModule } from '../../common/prisma/prisma.module';
import { IdentityModule } from '../identity/identity.module';
import { StorageModule } from '../../common/storage/storage.module';
import { SafetyModule } from '../safety/safety.module';
import { ChatService } from './services/chat.service';
import { VoiceMessageService } from './services/voice-message.service';
import { ReadReceiptsService } from './services/read-receipts.service';
import { YourTurnService } from './services/your-turn.service';
import { DatePlanService } from './services/date-plan.service';
import { AvailabilityDateCap } from './date-planner/availability-date-cap.service';
import { DateCheckInJob } from './jobs/date-check-in.job';
import { DatePlannerCleanupJob } from './jobs/date-planner-cleanup.job';
import { ChatController } from './controllers/chat.controller';
import { DatePlanController } from './controllers/date-plan.controller';
import { ChatGateway } from './gateways/chat.gateway';

@Module({
  imports: [PrismaModule, StorageModule, IdentityModule, SafetyModule],
  controllers: [ChatController, DatePlanController],
  providers: [
    ChatService,
    VoiceMessageService,
    ReadReceiptsService,
    YourTurnService,
    DatePlanService,
    AvailabilityDateCap,
    DateCheckInJob,
    DatePlannerCleanupJob,
    ChatGateway,
  ],
  exports: [ChatService, YourTurnService, ChatGateway],
})
export class CommunicationModule {}
