/**
 * Health Check Controller
 *
 * Endpoints for container health checks and service monitoring.
 */

import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Liveness check (static, never touches a dependency)' })
  check() {
    return {
      status: 'healthy',
      service: 'core-api',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  @ApiOperation({
    summary: 'Readiness check for load balancers',
    description:
      'Checks PostgreSQL (SELECT 1) and, when REDIS_URL is configured, Redis (PING), each with a ' +
      'short timeout. 200 when ready, 503 when a required dependency is down. ' +
      '`/health` stays a static liveness answer.',
  })
  async ready() {
    const report = await this.health.checkReadiness();
    if (report.status !== 'ready') {
      throw new ServiceUnavailableException(report);
    }
    return report;
  }

  @Get('live')
  @ApiOperation({ summary: 'Liveness check for orchestration' })
  live() {
    return {
      status: 'alive',
      uptime: process.uptime(),
      memory: process.memoryUsage(),
    };
  }
}
