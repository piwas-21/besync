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
 */

import { Module } from '@nestjs/common';

import { PrismaModule } from '../../common/prisma/prisma.module';
import { IdentityModule } from '../identity/identity.module';
import { SafetyModule } from '../safety/safety.module';
import { ChatService } from './services/chat.service';
import { YourTurnService } from './services/your-turn.service';
import { ChatController } from './controllers/chat.controller';
import { ChatGateway } from './gateways/chat.gateway';

@Module({
  imports: [PrismaModule, IdentityModule, SafetyModule],
  controllers: [ChatController],
  providers: [ChatService, YourTurnService, ChatGateway],
  exports: [ChatService, YourTurnService, ChatGateway],
})
export class CommunicationModule {}
