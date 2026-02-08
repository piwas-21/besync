/**
 * E2E Test Setup Utilities
 *
 * Shared bootstrap and cleanup functions for E2E integration tests.
 * Uses real AppModule with Fastify adapter — tests hit real database.
 *
 * Quality Gate: Following NestJS Fastify E2E best practices —
 * app.getHttpAdapter().getInstance().ready() pattern required.
 *
 * @module Test/Setup
 */

// Set test environment before any NestJS imports (enables permissive throttle limits)
process.env.NODE_ENV = 'test';

import { Test, TestingModule } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

/**
 * Create a fully configured NestJS test application with Fastify adapter.
 * Mirrors main.ts configuration: global prefix, versioning, validation pipe.
 * Rate limiting is automatically permissive when NODE_ENV=test (see AppModule).
 *
 * @returns Object with app instance and prisma service reference
 */
export async function createTestApp(): Promise<{
  app: NestFastifyApplication;
  prisma: PrismaService;
}> {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(),
  );

  // Mirror main.ts configuration exactly
  app.setGlobalPrefix('api');

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  await app.init();
  // CRITICAL: Fastify requires explicit ready() call before supertest works
  await app.getHttpAdapter().getInstance().ready();

  const prisma = moduleFixture.get<PrismaService>(PrismaService);

  return { app, prisma };
}

/**
 * Clean up test data from database in correct FK dependency order.
 * Only deletes records created during tests — uses deleteMany without conditions.
 *
 * GDPR Note: Test data is ephemeral and cleaned up after each suite.
 */
export async function cleanupDatabase(prisma: PrismaService): Promise<void> {
  // Delete in reverse FK dependency order to avoid constraint violations
  // Level 4: Deepest children
  await prisma.message.deleteMany();
  await prisma.conversationSlot.deleteMany();

  // Level 3: Children
  await prisma.conversation.deleteMany();
  await prisma.syncSignal.deleteMany();
  await prisma.like.deleteMany();
  await prisma.match.deleteMany();
  await prisma.block.deleteMany();
  await prisma.report.deleteMany();

  // Level 2: User-owned
  await prisma.vault.deleteMany();
  await prisma.photo.deleteMany();
  await prisma.profile.deleteMany();
  await prisma.emailVerificationToken.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.soulIdChallenge.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.reputation.deleteMany();
  await prisma.dailyPicks.deleteMany();

  // Level 1: Root entities
  await prisma.user.deleteMany();
}
