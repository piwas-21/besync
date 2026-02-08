/**
 * E2E Test Auth Helper
 *
 * Utility for creating authenticated test users.
 * Generates unique emails to prevent collisions between test runs.
 *
 * @module Test/AuthHelper
 */

import * as request from 'supertest';
import { NestFastifyApplication } from '@nestjs/platform-fastify';

interface TestUser {
  accessToken: string;
  email: string;
  password: string;
}

/**
 * Register a new user and return authentication credentials.
 * Uses unique email based on timestamp to prevent collisions.
 *
 * @param app - NestJS Fastify application instance
 * @param overrides - Optional field overrides for registration
 * @returns TestUser with accessToken, email, and password
 */
export async function registerAndLogin(
  app: NestFastifyApplication,
  overrides?: { email?: string; password?: string },
): Promise<TestUser> {
  const email = overrides?.email ?? `e2e-${Date.now()}-${Math.random().toString(36).substring(7)}@test.besync.app`;
  const password = overrides?.password ?? 'E2eTest!Pass123';

  // Register
  const registerRes = await request(app.getHttpServer())
    .post('/api/v1/auth/register')
    .send({ email, password })
    .expect(201);

  const accessToken: string = registerRes.body.accessToken ?? registerRes.body.token;

  if (!accessToken) {
    throw new Error(`Registration did not return a token. Body: ${JSON.stringify(registerRes.body)}`);
  }

  return { accessToken, email, password };
}

/**
 * Login with existing credentials and return a fresh token.
 *
 * @param app - NestJS Fastify application instance
 * @param email - User email
 * @param password - User password
 * @returns accessToken string
 */
export async function loginUser(
  app: NestFastifyApplication,
  email: string,
  password: string,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ email, password })
    .expect(200);

  return res.body.accessToken ?? res.body.token;
}
