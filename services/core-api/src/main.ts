/**
 * TrueMatch Core API - NestJS Application Entry Point
 *
 * The main backend service following Domain-Driven Design principles.
 * Uses Fastify for improved performance over Express.
 */

import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  // Create NestJS app with Fastify adapter for better performance
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: true }),
  );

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
    origin: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3001'],
    credentials: true,
  });

  // Swagger API documentation
  const config = new DocumentBuilder()
    .setTitle('TrueMatch API')
    .setDescription('The Digital Renaissance - Dating & Networking Platform')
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

  // Start the server
  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0');

  console.log(`
  🚀 TrueMatch Core API is running!
  
  📍 API:     http://localhost:${port}/api/v1
  📚 Docs:    http://localhost:${port}/docs
  💜 Health:  http://localhost:${port}/api/v1/health
  
  ─────────────────────────────────────
  "Building the Digital Renaissance"
  ─────────────────────────────────────
  `);
}

bootstrap();
