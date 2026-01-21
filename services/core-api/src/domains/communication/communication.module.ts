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
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { PrismaModule } from '../../common/prisma/prisma.module';
import { ChatService } from './services/chat.service';
import { ChatController } from './controllers/chat.controller';
import { ChatGateway } from './gateways/chat.gateway';

@Module({
  imports: [
    PrismaModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [ChatController],
  providers: [ChatService, ChatGateway],
  exports: [ChatService, ChatGateway],
})
export class CommunicationModule {}
