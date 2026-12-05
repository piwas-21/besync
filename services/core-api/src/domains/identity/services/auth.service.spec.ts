/**
 * Auth Service - Unit Tests (register, login, current user, logout basics)
 *
 * Sessions / refresh rotation live in auth.service.sessions.spec.ts, social sign-in in
 * auth.service.social.spec.ts, enumeration / backoff in auth.service.enumeration.spec.ts.
 *
 * @module Identity/Auth
 */

import * as bcrypt from 'bcrypt';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { createAuthHarness, mockUser, AuthHarness } from './auth.service.test-harness';
import { TEST_BCRYPT_ROUNDS } from '../testing/fast-bcrypt';

// Real bcrypt at a capped work factor: cost-12 hashing made these specs time out under load (T-077).
jest.mock('bcrypt', () => jest.requireActual('../testing/fast-bcrypt').fastBcrypt());

const IP = '198.51.100.9';
const PASSWORD = 'SecureP@ss123';
const STORED_HASH = bcrypt.hashSync(PASSWORD, TEST_BCRYPT_ROUNDS);
const OTHER_HASH = bcrypt.hashSync('other-password', TEST_BCRYPT_ROUNDS);

describe('AuthService', () => {
  let h: AuthHarness;

  beforeEach(() => {
    h = createAuthHarness();
  });

  // Spies are restored even when an assertion fails, so a failure cannot leak a stub into later tests.
  afterEach(() => {
    jest.restoreAllMocks();
  });

  // Unknown email: the service compares against its cost-12 dummy hash (~350 ms, no cap can speed
  // it up). Specs that do not assert on that compare stub it out.
  const stubDummyCompare = () => jest.spyOn(bcrypt, 'compare').mockResolvedValue(false as never);

  // ============================================
  // REGISTER TESTS
  // ============================================
  describe('register', () => {
    const registerDto = {
      email: 'newuser@example.com',
      password: 'SecureP@ss123',
      phoneNumber: '+31698765432',
    };

    it('should_create_user_when_email_not_exists', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue({ ...mockUser, email: registerDto.email });

      const result = await h.service.register(registerDto);

      expect(result).toHaveProperty('user');
      expect(result).toHaveProperty('token');
      expect(result.user.email).toBe(registerDto.email);
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('should_not_expose_internal_session_and_identity_columns', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue({ ...mockUser, googleSub: 'g-1', appleSub: 'a-1' });

      const result: any = await h.service.register(registerDto);

      expect(result.user).not.toHaveProperty('tokenVersion');
      expect(result.user).not.toHaveProperty('googleSub');
      expect(result.user).not.toHaveProperty('appleSub');
    });

    it('should_answer_a_duplicate_email_with_the_same_generic_error_as_any_failed_registration', async () => {
      h.prisma.user.findUnique.mockResolvedValue(mockUser);

      const error = await h.service.register(registerDto).catch((e) => e);

      expect(error).toBeInstanceOf(BadRequestException);
      expect(error.message).not.toMatch(/already registered|already exists|taken/i);
      expect(h.prisma.user.create).not.toHaveBeenCalled();
    });

    it('should_still_hash_the_password_for_a_duplicate_email (no timing difference)', async () => {
      h.prisma.user.findUnique.mockResolvedValue(mockUser);
      const hashSpy = jest.spyOn(bcrypt, 'hash');

      await h.service.register(registerDto).catch(() => undefined);

      expect(hashSpy).toHaveBeenCalledWith(registerDto.password, 12);
      hashSpy.mockRestore();
    });

    it('should_answer_a_unique_constraint_race_with_the_same_generic_error', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockRejectedValue({ code: 'P2002' });

      await expect(h.service.register(registerDto)).rejects.toThrow(BadRequestException);
    });

    it('should_normalise_the_email_before_lookup_and_insert', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue(mockUser);

      await h.service.register({ ...registerDto, email: '  NewUser@Example.COM ' });

      expect(h.prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'newuser@example.com' },
      });
      expect(h.prisma.user.create.mock.calls[0]![0].data.email).toBe('newuser@example.com');
    });

    it('should_hash_password_before_storing', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue(mockUser);

      await h.service.register(registerDto);

      const createCall = h.prisma.user.create.mock.calls[0]![0] as {
        data: { passwordHash: string };
      };
      expect(createCall.data.passwordHash).not.toBe(registerDto.password);
      expect(createCall.data.passwordHash).toMatch(/^\$2[aby]\$/); // bcrypt pattern
    });

    it('should_return_access_and_refresh_token_on_successful_registration', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue(mockUser);

      const result = await h.service.register(registerDto);

      expect(result.token).toBeDefined();
      expect(result.refreshToken).toEqual(expect.any(String));
      expect(result.expiresIn).toBe(900);
      expect(h.jwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: mockUser.id,
          tv: 0,
          sid: expect.any(String),
          jti: expect.any(String),
        })
      );
    });
  });

  // ============================================
  // LOGIN TESTS
  // ============================================
  describe('login', () => {
    const loginDto = {
      email: 'test@example.com',
      password: PASSWORD,
    };

    it('should_return_user_and_tokens_when_credentials_valid', async () => {
      h.prisma.user.findUnique.mockResolvedValue({ ...mockUser, passwordHash: STORED_HASH });
      h.prisma.user.update.mockResolvedValue(mockUser);

      const result = await h.service.login(loginDto);

      expect(result).toHaveProperty('user');
      expect(result).toHaveProperty('token');
      expect(result).toHaveProperty('refreshToken');
      expect(result.user.email).toBe(loginDto.email);
    });

    it('should_put_the_current_tokenVersion_in_the_access_token', async () => {
      h.prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        passwordHash: STORED_HASH,
        tokenVersion: 4,
      });
      h.prisma.user.update.mockResolvedValue(mockUser);

      await h.service.login(loginDto);

      expect(h.jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ tv: 4 }));
    });

    it.each(['SUSPENDED', 'BANNED', 'DELETED'] as const)(
      'should_reject_login_when_account_is_%s',
      async (accountStatus) => {
        h.prisma.user.findUnique.mockResolvedValue({
          ...mockUser,
          passwordHash: STORED_HASH,
          accountStatus,
        });

        await expect(h.service.login(loginDto)).rejects.toThrow(ForbiddenException);
        expect(h.prisma.user.update).not.toHaveBeenCalled();
      }
    );

    it('should_throw_unauthorized_when_user_not_found', async () => {
      stubDummyCompare();
      h.prisma.user.findUnique.mockResolvedValue(null);

      await expect(h.service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should_throw_unauthorized_when_password_invalid', async () => {
      h.prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        passwordHash: OTHER_HASH,
      });

      await expect(h.service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should_update_last_login_timestamp', async () => {
      h.prisma.user.findUnique.mockResolvedValue({ ...mockUser, passwordHash: STORED_HASH });
      h.prisma.user.update.mockResolvedValue(mockUser);

      await h.service.login(loginDto);

      expect(h.prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { lastLoginAt: expect.any(Date) },
      });
    });

    it('should_not_return_password_hash_in_response', async () => {
      h.prisma.user.findUnique.mockResolvedValue({ ...mockUser, passwordHash: STORED_HASH });
      h.prisma.user.update.mockResolvedValue(mockUser);

      const result = await h.service.login(loginDto);

      expect(result.user).not.toHaveProperty('passwordHash');
    });

    describe('enumeration and brute force', () => {
      it('should_run_a_bcrypt_compare_even_when_the_email_is_unknown', async () => {
        h.prisma.user.findUnique.mockResolvedValue(null);
        const compareSpy = jest.spyOn(bcrypt, 'compare');

        await h.service.login(loginDto, IP).catch(() => undefined);

        expect(compareSpy).toHaveBeenCalledTimes(1);
        // compared against a real cost-12 hash, not short-circuited
        expect(compareSpy.mock.calls[0]![1]).toMatch(/^\$2[aby]\$12\$/);
      });

      it('should_normalise_the_email_for_lookup_and_backoff', async () => {
        stubDummyCompare();
        h.prisma.user.findUnique.mockResolvedValue(null);

        await h.service
          .login({ ...loginDto, email: ' Test@Example.COM ' }, IP)
          .catch(() => undefined);

        expect(h.prisma.user.findUnique).toHaveBeenCalledWith({
          where: { email: 'test@example.com' },
        });
        expect(h.backoff.assertLoginAllowed).toHaveBeenCalledWith(
          'test@example.com',
          '198.51.100.9'
        );
      });

      it('should_key_the_lockout_on_a_placeholder_when_the_client_ip_is_unknown', async () => {
        stubDummyCompare();
        h.prisma.user.findUnique.mockResolvedValue(null);

        await h.service.login(loginDto).catch(() => undefined);

        expect(h.backoff.assertLoginAllowed).toHaveBeenCalledWith('test@example.com', 'unknown');
      });

      it('should_refuse_while_the_account_is_locked_without_touching_the_database', async () => {
        h.backoff.assertLoginAllowed.mockRejectedValue(new HttpException('locked', 429));

        await expect(h.service.login(loginDto, IP)).rejects.toThrow(HttpException);
        expect(h.prisma.user.findUnique).not.toHaveBeenCalled();
      });

      it('should_count_a_wrong_password_and_an_unknown_email_as_failures', async () => {
        // Unknown email: the service compares against its cost-12 dummy hash, which no cap can
        // speed up. That compare has its own test above; here only its (false) result matters.
        const compareSpy = jest.spyOn(bcrypt, 'compare').mockImplementationOnce(async () => false);
        h.prisma.user.findUnique.mockResolvedValueOnce(null);
        await h.service.login(loginDto, IP).catch(() => undefined);

        // Wrong password: a real compare against a low-cost hash of another password.
        h.prisma.user.findUnique.mockResolvedValueOnce({ ...mockUser, passwordHash: OTHER_HASH });
        await h.service.login(loginDto, IP).catch(() => undefined);

        expect(compareSpy).toHaveBeenCalledTimes(2);

        expect(h.backoff.recordLoginFailure).toHaveBeenCalledTimes(2);
        expect(h.backoff.recordLoginFailure).toHaveBeenCalledWith(
          'test@example.com',
          '198.51.100.9'
        );
        expect(h.backoff.recordLoginSuccess).not.toHaveBeenCalled();
      });

      it('should_clear_the_failure_counter_on_success', async () => {
        h.prisma.user.findUnique.mockResolvedValue({ ...mockUser, passwordHash: STORED_HASH });
        h.prisma.user.update.mockResolvedValue(mockUser);

        await h.service.login(loginDto, IP);

        expect(h.backoff.recordLoginSuccess).toHaveBeenCalledWith(
          'test@example.com',
          '198.51.100.9'
        );
        expect(h.backoff.recordLoginFailure).not.toHaveBeenCalled();
      });
    });
  });

  // ============================================
  // GET CURRENT USER TESTS
  // ============================================
  describe('getCurrentUser', () => {
    it('should_return_user_with_profile_when_exists', async () => {
      const userWithProfile = {
        ...mockUser,
        profile: {
          id: 'profile-id',
          displayName: 'Test User',
          datingMode: 'OPEN_TO_EITHER',
        },
      };
      h.prisma.user.findUnique.mockResolvedValue(userWithProfile);

      const result: any = await h.service.getCurrentUser(mockUser.id);

      expect(result).toHaveProperty('profile');
      expect(result.profile.displayName).toBe('Test User');
    });

    it('should_throw_unauthorized_when_user_not_found', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);

      await expect(h.service.getCurrentUser('non-existent-id')).rejects.toThrow(
        UnauthorizedException
      );
    });

    describe('photoVerified is derived from the lead photo', () => {
      const verifiedUser = { ...mockUser, photoVerified: true, photoVerifiedPhotoId: 'photo-1' };

      it('is true while the verified photo is the lead, and the internal id is not exposed', async () => {
        h.prisma.user.findUnique.mockResolvedValue(verifiedUser);
        h.prisma.photo.findFirst.mockResolvedValue({ id: 'photo-1', url: 'u' });

        const result: any = await h.service.getCurrentUser(mockUser.id);

        expect(result.photoVerified).toBe(true);
        expect(result).not.toHaveProperty('photoVerifiedPhotoId');
        expect(result).not.toHaveProperty('passwordHash');
      });

      it('is false when another photo leads now, although the stored flag is still set', async () => {
        h.prisma.user.findUnique.mockResolvedValue(verifiedUser);
        h.prisma.photo.findFirst.mockResolvedValue({ id: 'stolen', url: 'u' });

        const result: any = await h.service.getCurrentUser(mockUser.id);

        expect(result.photoVerified).toBe(false);
      });

      it('is false for a pre-migration row (flag set, no verified photo id)', async () => {
        h.prisma.user.findUnique.mockResolvedValue({ ...verifiedUser, photoVerifiedPhotoId: null });
        h.prisma.photo.findFirst.mockResolvedValue({ id: 'photo-1', url: 'u' });

        const result: any = await h.service.getCurrentUser(mockUser.id);

        expect(result.photoVerified).toBe(false);
      });
    });
  });
});
