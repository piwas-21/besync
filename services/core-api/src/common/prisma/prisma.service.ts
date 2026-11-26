/**
 * Prisma Service (Prisma 7+)
 * 
 * Database client wrapper for NestJS with PostgreSQL adapter.
 * Uses composition pattern as Prisma 7 PrismaClient is a factory.
 */

import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
// Import from generated Prisma client (Prisma 7 output path)
import { PrismaClient } from '../../../prisma/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

// Parse DATABASE_URL for explicit connection parameters
const parseDbUrl = (url: string | undefined) => {
  if (!url) {
    return { host: 'localhost', port: 5432, user: 'besync', password: 'besync_dev', database: 'besync' };
  }
  try {
    const parsed = new URL(url);
    return {
      host: parsed.hostname || 'localhost',
      port: parseInt(parsed.port) || 5432,
      user: parsed.username || 'besync',
      password: parsed.password || 'besync_dev',
      database: parsed.pathname.replace('/', '') || 'besync',
    };
  } catch {
    return { host: 'localhost', port: 5432, user: 'besync', password: 'besync_dev', database: 'besync' };
  }
};

const dbParams = parseDbUrl(process.env.DATABASE_URL);

// Create singleton adapter with explicit connection parameters
const adapter = new PrismaPg({ 
  connectionString: `postgresql://${dbParams.user}:${dbParams.password}@${dbParams.host}:${dbParams.port}/${dbParams.database}`
});

// Create the Prisma client instance
const prismaClient = new PrismaClient({ adapter });

// Export type for use elsewhere
export type PrismaClientType = typeof prismaClient;

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  // Expose all model accessors directly
  get user() { return prismaClient.user; }
  get profile() { return prismaClient.profile; }
  get photo() { return prismaClient.photo; }
  get vault() { return prismaClient.vault; }
  get soulIdChallenge() { return prismaClient.soulIdChallenge; }
  get emailVerificationToken() { return prismaClient.emailVerificationToken; }
  get passwordResetToken() { return prismaClient.passwordResetToken; }
  get refreshToken() { return prismaClient.refreshToken; }
  get like() { return prismaClient.like; }
  get syncSignal() { return prismaClient.syncSignal; }
  get match() { return prismaClient.match; }
  get block() { return prismaClient.block; }
  get conversation() { return prismaClient.conversation; }
  get message() { return prismaClient.message; }
  get conversationSlot() { return prismaClient.conversationSlot; }
  get reputation() { return prismaClient.reputation; }
  get subscription() { return prismaClient.subscription; }
  get paymentWebhookEvent() { return prismaClient.paymentWebhookEvent; }
  get report() { return prismaClient.report; }
  get dailyPicks() { return prismaClient.dailyPicks; }
  get referral() { return prismaClient.referral; }
  get voiceSession() { return prismaClient.voiceSession; }
  get relationship() { return prismaClient.relationship; }
  get charity() { return prismaClient.charity; }
  get donation() { return prismaClient.donation; }
  get shadowProfile() { return prismaClient.shadowProfile; }
  get prompt() { return prismaClient.prompt; }
  get profilePrompt() { return prismaClient.profilePrompt; }
  get deviceToken() { return prismaClient.deviceToken; }
  get notificationPreference() { return prismaClient.notificationPreference; }
  get consentRecord() { return prismaClient.consentRecord; }

  // Expose transaction methods
  get $transaction() { return prismaClient.$transaction.bind(prismaClient); }
  get $queryRaw() { return prismaClient.$queryRaw.bind(prismaClient); }
  get $executeRaw() { return prismaClient.$executeRaw.bind(prismaClient); }

  async onModuleInit() {
    await prismaClient.$connect();
  }

  async onModuleDestroy() {
    await prismaClient.$disconnect();
  }
}
