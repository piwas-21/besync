/**
 * BeSync Core API - Root Application Module
 *
 * Orchestrates all domain modules following DDD principles.
 * Social Synchronization Protocol architecture.
 */

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';

// Common modules
import { PrismaModule } from './common/prisma/prisma.module';
import { RedisModule } from './common/redis/redis.module';
import { HealthModule } from './common/health/health.module';

// Domain modules
import { IdentityModule } from './domains/identity/identity.module';
import { ConnectionModule } from './domains/connection/connection.module';
import { CommunicationModule } from './domains/communication/communication.module';
import { ReputationModule } from './domains/reputation/reputation.module';
import { SubscriptionModule } from './domains/subscription/subscription.module';
import { SafetyModule } from './domains/safety/safety.module';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),

    // Rate limiting (Anti-Dopamine: prevent abuse)
    ThrottlerModule.forRoot([
      {
        name: 'short',
        ttl: 1000, // 1 second
        limit: 3, // 3 requests per second
      },
      {
        name: 'medium',
        ttl: 10000, // 10 seconds
        limit: 20, // 20 requests per 10 seconds
      },
      {
        name: 'long',
        ttl: 60000, // 1 minute
        limit: 100, // 100 requests per minute
      },
    ]),

    // Database
    PrismaModule,

    // Redis cache and token blacklist
    RedisModule,

    // Health check
    HealthModule,

    // Domain modules - Digital Renaissance
    IdentityModule,      // Soul ID, Auth, Profiles (IMPLEMENTED)
    ConnectionModule,    // Matching, Vault, Serendipity (placeholder)
    // CommunicationModule, // Chat, Slots, Entropy - TEMPORARILY DISABLED for DI fix
    ReputationModule,    // Karma, Badges (placeholder)
    SubscriptionModule,  // Premium, Freeze (placeholder)
    SafetyModule,        // Reports, Moderation (placeholder)
  ],
})
export class AppModule {}
