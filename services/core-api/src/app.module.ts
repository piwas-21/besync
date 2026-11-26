/**
 * BeSync Core API - Root Application Module
 *
 * Orchestrates all domain modules following DDD principles.
 * Social Synchronization Protocol architecture.
 */

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';

// Common modules
import { PrismaModule } from './common/prisma/prisma.module';
import { RedisModule } from './common/redis/redis.module';
import { RedisThrottlerStorage } from './common/redis/redis-throttler.storage';
import { HealthModule } from './common/health/health.module';
import { StorageModule } from './common/storage/storage.module';
import { AppVersionModule } from './common/app-version/app-version.module';

// Domain modules
import { IdentityModule } from './domains/identity/identity.module';
import { ConnectionModule } from './domains/connection/connection.module';
import { CommunicationModule } from './domains/communication/communication.module';
import { ReputationModule } from './domains/reputation/reputation.module';
import { SubscriptionModule } from './domains/subscription/subscription.module';
import { SafetyModule } from './domains/safety/safety.module';
import { NotificationsModule } from './domains/notifications/notifications.module';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),

    // Rate limiting — OWASP A07 brute force protection
    // Uses process.env directly (not ConfigService) so test-setup.ts can set NODE_ENV=test
    // Hit counters live in Redis so the per-IP limits hold across instances (in-memory fallback
    // without Redis)
    ThrottlerModule.forRootAsync({
      // A provider of RedisModule (not built here), so Nest runs its shutdown hook
      inject: [RedisThrottlerStorage],
      useFactory: (storage: RedisThrottlerStorage) => {
        const isTest = process.env.NODE_ENV === 'test';
        if (isTest) {
          return { throttlers: [{ ttl: 1000, limit: 10000 }], storage }; // Permissive for E2E tests
        }
        return {
          throttlers: [
            { name: 'short', ttl: 1000, limit: 3 }, // 3 req/sec
            { name: 'medium', ttl: 10000, limit: 20 }, // 20 req/10s
            { name: 'long', ttl: 60000, limit: 100 }, // 100 req/min
          ],
          storage,
        };
      },
    }),

    // Forced update: 426 for app builds below MIN_SUPPORTED_APP_VERSION (HTTP guard + socket policy)
    AppVersionModule,

    // Database
    PrismaModule,

    // Redis cache and token blacklist
    RedisModule,

    // Health check
    HealthModule,

    // Cloud storage (Cloudflare R2) — @Global
    StorageModule,

    // Domain modules - Digital Renaissance
    IdentityModule, // Soul ID, Auth, Profiles (IMPLEMENTED)
    ConnectionModule, // Matching, Vault, Serendipity (placeholder)
    CommunicationModule, // Chat, Slots, Entropy
    ReputationModule, // Karma, Badges (placeholder)
    SubscriptionModule, // Premium, Freeze (placeholder)
    SafetyModule, // Reports, Moderation (placeholder)
    NotificationsModule, // Expo push: device tokens, preferences, match/message pushes
  ],
  providers: [
    // Global rate limiting — OWASP A07 brute force protection
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
