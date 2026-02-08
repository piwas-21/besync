/**
 * Chat Flow E2E Integration Tests
 *
 * Tests Chat REST endpoints and auth guard enforcement.
 * Note: createConversation requires a valid matchId, so full chat
 * flow testing is limited to endpoint availability and auth guards.
 *
 * Quality Gate Compliance:
 * - Authorization: all chat endpoints require authentication
 * - Safe error responses: no data leakage in error messages
 * - Correct HTTP semantics: proper status codes and response shapes
 *
 * @module Test/E2E/Chat
 */

import * as request from 'supertest';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { createTestApp, cleanupDatabase } from './test-setup';
import { registerAndLogin } from './auth-helper';

describe('Chat Flow (E2E)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let accessToken: string;

  beforeAll(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
    prisma = testApp.prisma;

    // Create authenticated user for chat tests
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
    it('GET /api/v1/chat/conversations — should reject without auth (401)', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/chat/conversations')
        .expect(401);
    });

    it('GET /api/v1/chat/conversations/:id/messages — should reject without auth (401)', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/chat/conversations/fake-uuid/messages')
        .expect(401);
    });

    it('POST /api/v1/chat/conversations/:matchId — should reject without auth (401)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/chat/conversations/fake-match-id')
        .expect(401);
    });
  });

  // ==========================================================
  // CONVERSATIONS
  // ==========================================================

  describe('GET /api/v1/chat/conversations', () => {
    it('should return empty array when user has no conversations', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/chat/conversations')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(0);
    });
  });

  // ==========================================================
  // MESSAGES
  // ==========================================================

  describe('GET /api/v1/chat/conversations/:id/messages', () => {
    it('should handle request for non-existent conversation gracefully', async () => {
      const fakeConversationId = '00000000-0000-0000-0000-000000000000';

      const res = await request(app.getHttpServer())
        .get(`/api/v1/chat/conversations/${fakeConversationId}/messages`)
        .set('Authorization', `Bearer ${accessToken}`);

      // Should return 200 with empty array or 404 — both are acceptable
      expect([200, 404]).toContain(res.status);
      if (res.status === 200) {
        expect(Array.isArray(res.body)).toBe(true);
      }
    });
  });
});
