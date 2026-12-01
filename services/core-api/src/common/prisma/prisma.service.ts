/**
 * Prisma Service (Prisma 7+)
 *
 * Database client wrapper for NestJS with PostgreSQL adapter.
 * Uses composition pattern as Prisma 7 PrismaClient is a factory.
 */

import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
// Import from generated Prisma client (Prisma 7 output path)
import { PrismaClient } from '../../../prisma/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { resolveDatabaseUrl } from './database-url';

// Created lazily (first PrismaService construction), after .env files are loaded.
// Production-like environments must set DATABASE_URL (throws at startup otherwise);
// development/test fall back to DEV_DATABASE_URL or POSTGRES_* (see database-url.ts).
function createPrismaClient() {
  const adapter = new PrismaPg({ connectionString: resolveDatabaseUrl(process.env) });
  return new PrismaClient({ adapter });
}

type PrismaClientInstance = ReturnType<typeof createPrismaClient>;
let sharedClient: PrismaClientInstance | undefined;

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly client: PrismaClientInstance;

  constructor() {
    sharedClient ??= createPrismaClient();
    this.client = sharedClient;
  }

  // Expose all model accessors directly
  get user() {
    return this.client.user;
  }
  get profile() {
    return this.client.profile;
  }
  get photo() {
    return this.client.photo;
  }
  get vault() {
    return this.client.vault;
  }
  get soulIdChallenge() {
    return this.client.soulIdChallenge;
  }
  get emailVerificationToken() {
    return this.client.emailVerificationToken;
  }
  get passwordResetToken() {
    return this.client.passwordResetToken;
  }
  get refreshToken() {
    return this.client.refreshToken;
  }
  get like() {
    return this.client.like;
  }
  get syncSignal() {
    return this.client.syncSignal;
  }
  get match() {
    return this.client.match;
  }
  get block() {
    return this.client.block;
  }
  get conversation() {
    return this.client.conversation;
  }
  get message() {
    return this.client.message;
  }
  get conversationSlot() {
    return this.client.conversationSlot;
  }
  get reputation() {
    return this.client.reputation;
  }
  get subscription() {
    return this.client.subscription;
  }
  get paymentWebhookEvent() {
    return this.client.paymentWebhookEvent;
  }
  get report() {
    return this.client.report;
  }
  get dailyPicks() {
    return this.client.dailyPicks;
  }
  get referral() {
    return this.client.referral;
  }
  get voiceSession() {
    return this.client.voiceSession;
  }
  get relationship() {
    return this.client.relationship;
  }
  get charity() {
    return this.client.charity;
  }
  get donation() {
    return this.client.donation;
  }
  get shadowProfile() {
    return this.client.shadowProfile;
  }
  get prompt() {
    return this.client.prompt;
  }
  get discoveryFilterSettings() {
    return this.client.discoveryFilterSettings;
  }
  get profilePrompt() {
    return this.client.profilePrompt;
  }
  get deviceToken() {
    return this.client.deviceToken;
  }
  get notificationPreference() {
    return this.client.notificationPreference;
  }
  get consentRecord() {
    return this.client.consentRecord;
  }
  get dateAvailability() {
    return this.client.dateAvailability;
  }
  get datePlan() {
    return this.client.datePlan;
  }
  get dateCheckIn() {
    return this.client.dateCheckIn;
  }

  // Expose transaction methods
  get $transaction() {
    return this.client.$transaction.bind(this.client);
  }
  get $queryRaw() {
    return this.client.$queryRaw.bind(this.client);
  }
  get $executeRaw() {
    return this.client.$executeRaw.bind(this.client);
  }

  async onModuleInit() {
    await this.client.$connect();
  }

  async onModuleDestroy() {
    await this.client.$disconnect();
  }
}
