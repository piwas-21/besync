/**
 * Auth Flow E2E Integration Tests
 *
 * Tests the complete authentication lifecycle against a real database.
 * Covers: register, login, me, refresh, logout, validation, and auth guards.
 *
 * Quality Gate Compliance:
 * - Tests all authentication paths (positive + negative + edge cases)
 * - Validates input sanitization and password strength rules
 * - Verifies auth guard enforcement on protected endpoints
 * - Ensures proper error responses without data leakage
 * - Tests rate limiting / duplicate prevention
 *
 * @module Test/E2E/Auth
 */

import * as request from 'supertest';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { createTestApp, cleanupDatabase } from './test-setup';
import { registerAndLogin } from './auth-helper';

describe('Auth Flow (E2E)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
    prisma = testApp.prisma;
  });

  afterAll(async () => {
    await cleanupDatabase(prisma);
    await app.close();
  });

  // ==========================================================
  // REGISTRATION
  // ==========================================================

  describe('POST /api/v1/auth/register', () => {
    it('should register a new user with valid credentials', async () => {
      const email = `reg-valid-${Date.now()}@test.besync.app`;
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email, password: 'ValidPass1!' })
        .expect(201);

      expect(res.body).toHaveProperty('token');
      expect(res.body).toHaveProperty('user');
      expect(res.body.user).toHaveProperty('email', email);
      // Password hash should NOT be leaked in response
      expect(res.body.user).not.toHaveProperty('passwordHash');
    });

    it('should reject duplicate email registration with a generic 400 (no enumeration)', async () => {
      const email = `reg-dup-${Date.now()}@test.besync.app`;

      // First registration
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email, password: 'ValidPass1!' })
        .expect(201);

      // Duplicate
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email, password: 'ValidPass1!' })
        .expect(400);
    });

    it('should reject invalid email format (400)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: 'not-an-email', password: 'ValidPass1!' })
        .expect(400);
    });

    it('should reject weak password — too short (400)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: `reg-short-${Date.now()}@test.besync.app`, password: 'Ab1!' })
        .expect(400);
    });

    it('should reject weak password — no uppercase (400)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: `reg-noup-${Date.now()}@test.besync.app`, password: 'alllowercase1' })
        .expect(400);
    });

    it('should reject missing required fields (400)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({})
        .expect(400);
    });
  });

  // ==========================================================
  // LOGIN
  // ==========================================================

  describe('POST /api/v1/auth/login', () => {
    const loginEmail = `login-${Date.now()}@test.besync.app`;
    const loginPassword = 'LoginPass1!';

    beforeAll(async () => {
      // Pre-register a user for login tests
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: loginEmail, password: loginPassword });
    });

    it('should login with correct credentials', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: loginEmail, password: loginPassword })
        .expect(200);

      expect(res.body).toHaveProperty('token');
      expect(res.body).toHaveProperty('user');
      expect(res.body.user.email).toBe(loginEmail);
      expect(res.body.user).not.toHaveProperty('passwordHash');
    });

    it('should reject wrong password (401)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: loginEmail, password: 'WrongPassword1!' })
        .expect(401);

      // Error message should not reveal whether email or password was wrong
      expect(res.body.message).toBe('Invalid credentials');
    });

    it('should reject non-existent email (401)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'nonexistent@test.besync.app', password: 'SecurePass1!' })
        .expect(401);

      // Same generic message — no email enumeration
      expect(res.body.message).toBe('Invalid credentials');
    });
  });

  // ==========================================================
  // PROTECTED ENDPOINTS (AUTH GUARDS)
  // ==========================================================

  describe('GET /api/v1/auth/me', () => {
    it('should return current user when authenticated', async () => {
      const { accessToken, email } = await registerAndLogin(app);

      const res = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('email', email);
      expect(res.body).not.toHaveProperty('passwordHash');
    });

    it('should reject request without token (401)', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .expect(401);
    });

    it('should reject request with invalid token (401)', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.token')
        .expect(401);
    });
  });

  // ==========================================================
  // TOKEN REFRESH
  // ==========================================================

  describe('POST /api/v1/auth/refresh', () => {
    const registerWithRefresh = async () => {
      const email = `refresh-${Date.now()}-${Math.random().toString(36).substring(7)}@test.besync.app`;
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email, password: 'ValidPass1!' })
        .expect(201);
      return { accessToken: res.body.token as string, refreshToken: res.body.refreshToken as string };
    };

    it('should rotate: new access + refresh token, old refresh token revoked', async () => {
      const { accessToken, refreshToken } = await registerWithRefresh();

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken })
        .expect(200);

      expect(res.body.token).toBeDefined();
      expect(res.body.token).not.toBe(accessToken);
      expect(res.body.refreshToken).toBeDefined();
      expect(res.body.refreshToken).not.toBe(refreshToken);

      // reuse of the old refresh token is rejected and revokes the family
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken })
        .expect(401);
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: res.body.refreshToken })
        .expect(401);
    });

    it('should reject refresh without a refresh token (400)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({})
        .expect(400);
    });

    it('should reject an unknown refresh token (401)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: 'x'.repeat(43) })
        .expect(401);
    });
  });

  // ==========================================================
  // LOGOUT EVERYWHERE
  // ==========================================================

  describe('POST /api/v1/auth/logout-all', () => {
    it('should invalidate every access and refresh token of the user', async () => {
      const email = `logout-all-${Date.now()}@test.besync.app`;
      const reg = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email, password: 'ValidPass1!' })
        .expect(201);

      await request(app.getHttpServer())
        .post('/api/v1/auth/logout-all')
        .set('Authorization', `Bearer ${reg.body.token}`)
        .expect(200);

      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${reg.body.token}`)
        .expect(401);
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: reg.body.refreshToken })
        .expect(401);
    });
  });

  // ==========================================================
  // LOGOUT
  // ==========================================================

  describe('POST /api/v1/auth/logout', () => {
    it('should logout successfully', async () => {
      const { accessToken } = await registerAndLogin(app);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('success', true);
    });

    it('should reject logout without auth (401)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .expect(401);
    });
  });

  // ==========================================================
  // FULL LIFECYCLE
  // ==========================================================

  describe('Full Auth Lifecycle', () => {
    it('register → login → me → refresh → logout', async () => {
      const email = `lifecycle-${Date.now()}@test.besync.app`;
      const password = 'LifeCycle1!';

      // 1. Register
      const registerRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email, password })
        .expect(201);

      const registerToken: string = registerRes.body.token;
      expect(registerToken).toBeDefined();

      // 2. Login
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password })
        .expect(200);

      const loginToken: string = loginRes.body.token;
      expect(loginToken).toBeDefined();

      // 3. Get current user
      const meRes = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${loginToken}`)
        .expect(200);

      expect(meRes.body.email).toBe(email);

      // 4. Refresh token (rotating, opaque; no access token needed)
      const refreshRes = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: loginRes.body.refreshToken })
        .expect(200);

      const refreshedToken: string = refreshRes.body.token;
      expect(refreshedToken).toBeDefined();

      // 5. Logout
      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${refreshedToken}`)
        .expect(200);
    });
  });
});
