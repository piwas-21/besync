/**
 * Auth Service - social replay protection wiring (login and link).
 *
 * The first block uses a mocked guard to pin WHEN it is called (after verification, before any
 * database access); the second runs the real SocialReplayGuard on a shared mock Redis to prove a
 * token cannot be used twice.
 */

import { UnauthorizedException } from '@nestjs/common';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import { createMockRedisService } from '../../../common/redis/testing/mock-redis';
import { SocialProvider, SocialPurpose } from '../dto/social-login.dto';
import { createAuthHarness, mockUser } from './auth.service.test-harness';
import { SocialReplayGuard } from './social-replay-guard.service';

const nowSeconds = () => Math.floor(Date.now() / 1000);

const google = (overrides: Record<string, unknown> = {}) => ({
  provider: SocialProvider.GOOGLE,
  sub: 'google-sub-1',
  email: 'person@example.com',
  emailVerified: true,
  ...overrides,
});

const dto = { provider: SocialProvider.GOOGLE, idToken: 'id-token' };
const USER_ID = mockUser.id;

describe('AuthService social replay protection', () => {
  describe('the guard is called after verification and before any database access', () => {
    it('socialLogin passes the profile, token, login purpose and nonce', async () => {
      const h = createAuthHarness();
      const profile = google({ nonce: 'n1', expiresAt: 1_900_000_000 });
      h.socialVerifier.verify.mockResolvedValue(profile);
      h.prisma.user.findUnique.mockResolvedValue(mockUser);

      await h.service.socialLogin({ ...dto, nonce: 'n1' });

      expect(h.socialReplay.assertFresh).toHaveBeenCalledWith(profile, 'id-token', {
        purpose: SocialPurpose.LOGIN,
        nonce: 'n1',
      });
    });

    it('socialLogin does not touch the database or issue a session when the guard refuses', async () => {
      const h = createAuthHarness();
      h.socialVerifier.verify.mockResolvedValue(google());
      h.socialReplay.assertFresh.mockRejectedValue(new UnauthorizedException('reused'));

      await expect(h.service.socialLogin(dto)).rejects.toThrow(UnauthorizedException);

      expect(h.prisma.user.findUnique).not.toHaveBeenCalled();
      expect(h.prisma.user.create).not.toHaveBeenCalled();
      expect(h.prisma.user.update).not.toHaveBeenCalled();
      expect(h.jwt.sign).not.toHaveBeenCalled();
    });

    it('socialLogin does not call the guard when the token itself is invalid', async () => {
      const h = createAuthHarness();
      h.socialVerifier.verify.mockRejectedValue(new UnauthorizedException('bad token'));

      await expect(h.service.socialLogin(dto)).rejects.toThrow(UnauthorizedException);

      expect(h.socialReplay.assertFresh).not.toHaveBeenCalled();
    });

    it('linkSocial binds the nonce to the signed-in user', async () => {
      const h = createAuthHarness();
      const profile = google();
      h.socialVerifier.verify.mockResolvedValue(profile);
      h.prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(mockUser);

      await h.service.linkSocial(USER_ID, { ...dto, nonce: 'n2' });

      expect(h.socialReplay.assertFresh).toHaveBeenCalledWith(profile, 'id-token', {
        purpose: SocialPurpose.LINK,
        userId: USER_ID,
        nonce: 'n2',
      });
    });

    it('linkSocial does not touch the database when the guard refuses', async () => {
      const h = createAuthHarness();
      h.socialVerifier.verify.mockResolvedValue(google());
      h.socialReplay.assertFresh.mockRejectedValue(new UnauthorizedException('reused'));

      await expect(h.service.linkSocial(USER_ID, dto)).rejects.toThrow(UnauthorizedException);

      expect(h.prisma.user.findUnique).not.toHaveBeenCalled();
      expect(h.prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('with the real guard on a shared store', () => {
    const makeHarness = (config: Record<string, string> = {}) => {
      const redis = createMockRedisService();
      const guard = new SocialReplayGuard(new RecordStoreService(redis), redis, {
        get: (key: string) => ({ NODE_ENV: 'test', ...config })[key],
      } as never);
      return { h: createAuthHarness({}, guard), guard };
    };

    it('a social login token cannot be replayed (the second use is SOCIAL_TOKEN_REUSED)', async () => {
      const { h } = makeHarness();
      h.socialVerifier.verify.mockResolvedValue(google({ expiresAt: nowSeconds() + 600 }));
      h.prisma.user.findUnique.mockResolvedValue(mockUser);

      await expect(h.service.socialLogin(dto)).resolves.toMatchObject({ isNewUser: false });
      await expect(h.service.socialLogin(dto)).rejects.toMatchObject({
        response: { code: 'SOCIAL_TOKEN_REUSED' },
      });
    });

    it('a social link token cannot be replayed', async () => {
      const { h } = makeHarness();
      h.socialVerifier.verify.mockResolvedValue(google({ expiresAt: nowSeconds() + 600 }));
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(mockUser);

      await expect(h.service.linkSocial(USER_ID, dto)).resolves.toMatchObject({ success: true });
      await expect(h.service.linkSocial(USER_ID, dto)).rejects.toMatchObject({
        response: { code: 'SOCIAL_TOKEN_REUSED' },
      });
      expect(h.prisma.user.update).toHaveBeenCalledTimes(1);
    });

    it('a nonce issued for login does not work for linking', async () => {
      const { h, guard } = makeHarness();
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);
      h.socialVerifier.verify.mockResolvedValue(google({ nonce, expiresAt: nowSeconds() + 600 }));

      await expect(h.service.linkSocial(USER_ID, { ...dto, nonce })).rejects.toMatchObject({
        response: { code: 'SOCIAL_NONCE_INVALID' },
      });
      expect(h.prisma.user.update).not.toHaveBeenCalled();
    });

    it('with SOCIAL_NONCE_REQUIRED=true a login without a nonce is refused before the database', async () => {
      const { h } = makeHarness({ SOCIAL_NONCE_REQUIRED: 'true' });
      h.socialVerifier.verify.mockResolvedValue(google({ expiresAt: nowSeconds() + 600 }));

      await expect(h.service.socialLogin(dto)).rejects.toMatchObject({
        response: { code: 'SOCIAL_NONCE_REQUIRED' },
      });
      expect(h.prisma.user.findUnique).not.toHaveBeenCalled();
    });
  });
});
