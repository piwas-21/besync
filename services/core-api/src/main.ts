/**
 * BeSync Core API - NestJS Application Entry Point
 *
 * The Social Synchronization Protocol backend service.
 * Domain-Driven Design principles with Fastify for high performance.
 */

import { NestFactory, HttpAdapterHost } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from '@fastify/helmet';
import { AppModule } from './app.module';
import { initMonitoring, SentryExceptionFilter } from './common/monitoring';

async function bootstrap() {
  // Sentry must be initialised before the app is created. No-op without SENTRY_DSN.
  const monitoringEnabled = initMonitoring();

  // Create NestJS app with Fastify adapter for better performance
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: true }),
  );

  // Report unexpected errors / 5xx to Sentry (client responses unchanged)
  if (monitoringEnabled) {
    app.useGlobalFilters(new SentryExceptionFilter(app.get(HttpAdapterHost).httpAdapter));
  }

  // Security headers — OWASP A05 Security Misconfiguration
  const isDev = process.env.NODE_ENV !== 'production';
  await app.register(helmet, {
    contentSecurityPolicy: isDev ? false : undefined, // Disable CSP in dev for Swagger
  });

  // Global prefix for all routes
  app.setGlobalPrefix('api');

  // API versioning
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  // Global validation pipe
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

  // CORS configuration
  app.enableCors({
    origin: isDev 
      ? ['http://localhost:3001', 'http://localhost:8081', 'http://localhost:8082', 'http://localhost:19006', 'http://10.0.2.2:8081']
      : (process.env.CORS_ORIGINS?.split(',') || ['https://besync.app']),
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  });

  // Swagger API documentation — dev/staging only (OWASP A05)
  if (isDev) {
    const config = new DocumentBuilder()
      .setTitle('BeSync API')
      .setDescription('Social Synchronization Protocol - High-Frequency Connection Platform')
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('Identity', 'User authentication, profiles, Soul ID')
      .addTag('Connection', 'Matching, The Vault, Serendipity Engine')
      .addTag('Communication', 'Chat, Slot System, Digital Entropy')
      .addTag('Reputation', 'Karma Score, Badges, Reviews')
      .addTag('Subscription', 'Premium, Flex Freeze, Payments')
      .addTag('Safety', 'Reports, Moderation')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document);
  }

  // Start the server
  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0');

  console.log(`
  🚀 BeSync Core API is running!
  
  📍 API:     http://localhost:${port}/api/v1
  📚 Docs:    http://localhost:${port}/docs
  💜 Health:  http://localhost:${port}/api/v1/health
  
  ─────────────────────────────────────
  "Don't just match. Be Sync."
  ─────────────────────────────────────
  `);
}

bootstrap();
