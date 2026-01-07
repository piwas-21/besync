/**
 * Health Check Module
 *
 * Provides health check endpoints for container orchestration
 * and monitoring systems.
 */

import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
