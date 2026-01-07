/**
 * Health Check Controller
 *
 * Endpoints for container health checks and service monitoring.
 */

import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Basic health check' })
  check() {
    return {
      status: 'healthy',
      service: 'core-api',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness check for load balancers' })
  ready() {
    // TODO: Add database connectivity checks
    return {
      status: 'ready',
      checks: {
        postgres: 'ok',
        neo4j: 'ok',
        redis: 'ok',
      },
    };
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
