import { monitoringEnabled } from './instrument'; // must stay the first import (Sentry)

/**
 * BeSync Core API - NestJS Application Entry Point
 *
 * The Social Synchronization Protocol backend service.
 * Domain-Driven Design principles with Fastify for high performance.
 */

import { NestFactory, HttpAdapterHost } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger, ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from '@fastify/helmet';
import { AppModule } from './app.module';
import {
  JsonLogger,
  PINO_REDACT_PATHS,
  nestLevelsFrom,
  resolveLogLevel,
  runWithRequestId,
  toPinoLevel,
} from './common/logging';
import { SentryExceptionFilter } from './common/monitoring';
import { assertRedisConfigured } from './common/redis/redis-config';
import { useRedisSocketAdapter } from './common/redis/redis-io.adapter';
import { defaultStartupFailureDeps, handleStartupFailure } from './common/startup/startup-failure';
import {
  isProductionLike,
  parseTrustProxy,
  resolveCorsOrigins,
  toFastifyTrustProxy,
  trustProxyWarning,
} from './domains/identity/config/runtime-env';

async function bootstrap() {
  // Production-like: one JSON line per log (all Nest Logger call sites); development: readable text.
  const productionLike = isProductionLike(process.env.NODE_ENV);
  const logLevel = resolveLogLevel(process.env.LOG_LEVEL, productionLike);
  const appLogger = productionLike
    ? new JsonLogger(nestLevelsFrom(logLevel))
    : nestLevelsFrom(logLevel);
  if (productionLike) Logger.overrideLogger(appLogger);

  // Several instances share rate limits, OTP / selfie state, socket rooms and receipt checks
  // through Redis: a production-like start without REDIS_URL would silently split them.
  assertRedisConfigured(process.env);

  // A production deployment without TRUST_PROXY usually sits behind a proxy it does not trust
  const proxyWarning = trustProxyWarning(process.env);
  if (proxyWarning) {
    new Logger('Bootstrap').warn(proxyWarning);
  }

  // Create NestJS app with Fastify adapter for better performance
  // TRUST_PROXY (see .env.example): behind a load balancer the client IP comes from
  // X-Forwarded-For, otherwise the per-IP throttler sees only the balancer's address.
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      // pino JSON request logs; no headers or bodies are serialised, redaction is defence in depth
      logger: {
        level: toPinoLevel(logLevel),
        redact: { paths: PINO_REDACT_PATHS, censor: '[Redacted]' },
      },
      trustProxy: toFastifyTrustProxy(parseTrustProxy(process.env.TRUST_PROXY)),
    }),
    { logger: appLogger }
  );

  // Correlate application logs with the request: the Fastify request id travels via AsyncLocalStorage
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', (request: { id: string }, _reply: unknown, done: () => void) => {
      runWithRequestId(String(request.id), done);
    });

  // Socket.IO rooms and broadcasts across instances (REDIS_URL set); must precede app.init()
  useRedisSocketAdapter(app);

  // Report unexpected errors / 5xx to Sentry (client responses unchanged)
  if (monitoringEnabled) {
    app.useGlobalFilters(new SentryExceptionFilter(app.get(HttpAdapterHost).httpAdapter));
  }

  // Security headers — OWASP A05 Security Misconfiguration
  // Anything but an explicit `development` / `test` is production: a missing or unknown
  // NODE_ENV keeps Swagger off, CSP on and CORS strict.
  const isDev = !isProductionLike(process.env.NODE_ENV);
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
    })
  );

  // CORS configuration
  app.enableCors({
    // Same list as the chat WebSocket gateway (CORS_ORIGINS in production)
    origin: resolveCorsOrigins(process.env),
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
      .addTag('Connection', 'Matching, Discovery filters, Serendipity Engine')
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

  if (!isDev) {
    new Logger('Bootstrap').log(
      `BeSync Core API listening on port ${port} (api prefix /api/v1, health /api/v1/health)`
    );
    return;
  }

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

// A failed start logs, reports to Sentry when enabled, and exits 1 (never a half-started process).
bootstrap().catch((error: unknown) =>
  handleStartupFailure(error, defaultStartupFailureDeps(monitoringEnabled))
);
