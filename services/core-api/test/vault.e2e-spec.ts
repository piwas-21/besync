/**
 * Vault Flow E2E Integration Tests
 *
 * Tests The Vault feature — encrypted dealbreaker preferences.
 * Covers full CRUD lifecycle with auth guard enforcement.
 *
 * Quality Gate Compliance:
 * - Privacy-first: vault data is AES-256-GCM encrypted at rest
 * - GDPR: deletion permanently removes all dealbreaker data
 * - Authorization: user can only access their own vault
 * - Input validation: DTO validation on nested dealbreaker objects
 *
 * @module Test/E2E/Vault
 */

import * as request from 'supertest';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { createTestApp, cleanupDatabase } from './test-setup';
import { registerAndLogin } from './auth-helper';

describe('Vault Flow (E2E)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let accessToken: string;

  beforeAll(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
    prisma = testApp.prisma;

    // Create authenticated user for vault tests
    const user = await registerAndLogin(app);
    accessToken = user.accessToken;
  });

  afterAll(async () => {
    await cleanupDatabase(prisma);
    await app.close();
  });

  // ==========================================================
  // AUTH GUARD ENFORCEMENT
  // ==========================================================

  describe('Auth Guards', () => {
    it('GET /api/v1/vault — should reject without auth (401)', async () => {
      await request(app.getHttpServer()).get('/api/v1/vault').expect(401);
    });

    it('PUT /api/v1/vault — should reject without auth (401)', async () => {
      await request(app.getHttpServer())
        .put('/api/v1/vault')
        .send({ dealbreakers: {} })
        .expect(401);
    });

    it('DELETE /api/v1/vault — should reject without auth (401)', async () => {
      await request(app.getHttpServer()).delete('/api/v1/vault').expect(401);
    });
  });

  // ==========================================================
  // VAULT CRUD LIFECYCLE
  // ==========================================================

  describe('CRUD Lifecycle', () => {
    it('should return null when vault does not exist', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/vault')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      // Vault doesn't exist yet — response body should be empty/null
      expect(
        res.body === null || res.body === '' || Object.keys(res.body).length === 0
      ).toBeTruthy();
    });

    it('should create vault with dealbreakers', async () => {
      const dealbreakers = {
        physical: {
          minAge: 25,
          maxAge: 35,
          minHeight: 160,
          maxHeight: 190,
        },
        lifestyle: {
          acceptSmokers: false,
          acceptDrinkers: true,
          acceptWithChildren: true,
          acceptPetOwners: true,
        },
        values: {
          relationshipGoals: ['DATING', 'MARRIAGE'],
          educationLevels: ['BACHELORS', 'MASTERS'],
        },
      };

      const res = await request(app.getHttpServer())
        .put('/api/v1/vault')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ dealbreakers })
        .expect(200);

      expect(res.body).toHaveProperty('id');
      expect(res.body).toHaveProperty('userId');
      expect(res.body).toHaveProperty('dealbreakers');

      // Verify decrypted data matches input
      expect(res.body.dealbreakers.physical.minAge).toBe(25);
      expect(res.body.dealbreakers.physical.maxAge).toBe(35);
      expect(res.body.dealbreakers.lifestyle.acceptSmokers).toBe(false);
      expect(res.body.dealbreakers.values.relationshipGoals).toEqual(['DATING', 'MARRIAGE']);
    });

    it('should retrieve the created vault', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/vault')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('id');
      expect(res.body).toHaveProperty('dealbreakers');
      expect(res.body.dealbreakers.physical.minAge).toBe(25);
    });

    it('should update vault dealbreakers', async () => {
      const updatedDealbreakers = {
        physical: {
          minAge: 28,
          maxAge: 40,
        },
        lifestyle: {
          acceptSmokers: false,
          acceptDrinkers: false,
        },
      };

      const res = await request(app.getHttpServer())
        .put('/api/v1/vault')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ dealbreakers: updatedDealbreakers })
        .expect(200);

      expect(res.body.dealbreakers.physical.minAge).toBe(28);
      expect(res.body.dealbreakers.physical.maxAge).toBe(40);
      expect(res.body.dealbreakers.lifestyle.acceptDrinkers).toBe(false);
    });

    it('should delete vault (GDPR right to erasure)', async () => {
      await request(app.getHttpServer())
        .delete('/api/v1/vault')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(204);

      // Verify vault is gone
      const res = await request(app.getHttpServer())
        .get('/api/v1/vault')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(
        res.body === null || res.body === '' || Object.keys(res.body).length === 0
      ).toBeTruthy();
    });
  });

  // ==========================================================
  // USER ISOLATION
  // ==========================================================

  describe('User Isolation', () => {
    it('different users should have separate vaults', async () => {
      // User A creates vault
      const userA = await registerAndLogin(app);
      await request(app.getHttpServer())
        .put('/api/v1/vault')
        .set('Authorization', `Bearer ${userA.accessToken}`)
        .send({
          dealbreakers: {
            physical: { minAge: 30, maxAge: 45 },
          },
        })
        .expect(200);

      // User B has no vault
      const userB = await registerAndLogin(app);
      const res = await request(app.getHttpServer())
        .get('/api/v1/vault')
        .set('Authorization', `Bearer ${userB.accessToken}`)
        .expect(200);

      expect(
        res.body === null || res.body === '' || Object.keys(res.body).length === 0
      ).toBeTruthy();
    });
  });
});
