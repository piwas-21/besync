/**
 * Communication Domain Module
 * 
 * Handles: Chat, Slot System, Digital Entropy, Notifications
 * Digital Renaissance Features: Slot System (5 chats), Digital Entropy (24h fade)
 */

import { Module } from '@nestjs/common';
import { ChatController } from './controllers/chat.controller';
import { SlotController } from './controllers/slot.controller';
import { ChatService } from './services/chat.service';
import { SlotService } from './services/slot.service';
import { EntropyService } from './services/entropy.service';

@Module({
  controllers: [ChatController, SlotController],
  providers: [ChatService, SlotService, EntropyService],
  exports: [ChatService, SlotService, EntropyService],
})
export class CommunicationModule {}
