/**
 * Auth Controller - Unit Tests
 *
 * R4: Controller layer tests ensuring proper routing and service delegation.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from '../services/auth.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

const mockAuthService = {
  register: jest.fn(),
  login: jest.fn(),
  socialLogin: jest.fn(),
  verifyEmail: jest.fn(),
  resendVerificationEmail: jest.fn(),
  requestPasswordReset: jest.fn(),
  resetPassword: jest.fn(),
  refreshSession: jest.fn(),
  logoutAll: jest.fn(),
  linkSocial: jest.fn(),
  getCurrentUser: jest.fn(),
  logout: jest.fn(),
};

const mockUser = {
  id: '123e4567-e89b-12d3-a456-426614174000',
  email: 'test@besync.app',
};

const mockReq = {
  user: { sub: mockUser.id, email: mockUser.email, jti: 'token-jti-123', sid: 'session-1' },
};

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: mockAuthService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('register', () => {
    const dto = { email: 'new@besync.app', password: 'SecureP@ss123' };

    it('should delegate to authService.register', async () => {
      const expected = { user: mockUser, token: 'jwt-token' };
      mockAuthService.register.mockResolvedValue(expected);

      const result = await controller.register(dto as any);

      expect(mockAuthService.register).toHaveBeenCalledWith(dto);
      expect(result).toEqual(expected);
    });
  });

  describe('login', () => {
    const dto = { email: 'test@besync.app', password: 'SecureP@ss123' };

    it('should delegate to authService.login', async () => {
      const expected = { user: mockUser, token: 'jwt-token' };
      mockAuthService.login.mockResolvedValue(expected);

      const result = await controller.login(dto as any, '203.0.113.7');

      // the client IP (req.ip, honours TRUST_PROXY) keys the per-account lockout
      expect(mockAuthService.login).toHaveBeenCalledWith(dto, '203.0.113.7');
      expect(result).toEqual(expected);
    });
  });

  describe('socialLogin', () => {
    const dto = { provider: 'GOOGLE', token: 'google-id-token' };

    it('should delegate to authService.socialLogin', async () => {
      const expected = { user: mockUser, token: 'jwt-token', isNewUser: false };
      mockAuthService.socialLogin.mockResolvedValue(expected);

      const result = await controller.socialLogin(dto as any);

      expect(mockAuthService.socialLogin).toHaveBeenCalledWith(dto);
      expect(result).toEqual(expected);
    });
  });

  describe('verifyEmail', () => {
    it('should delegate to authService.verifyEmail with token', async () => {
      mockAuthService.verifyEmail.mockResolvedValue({ success: true });

      await controller.verifyEmail({ token: 'verify-token' } as any);

      expect(mockAuthService.verifyEmail).toHaveBeenCalledWith('verify-token');
    });
  });

  describe('resendVerification', () => {
    it('should delegate to authService.resendVerificationEmail', async () => {
      mockAuthService.resendVerificationEmail.mockResolvedValue({ success: true });

      await controller.resendVerification({ email: 'test@besync.app' } as any);

      expect(mockAuthService.resendVerificationEmail).toHaveBeenCalledWith('test@besync.app');
    });
  });

  describe('forgotPassword', () => {
    it('should delegate to authService.requestPasswordReset', async () => {
      mockAuthService.requestPasswordReset.mockResolvedValue({ success: true });

      await controller.forgotPassword({ email: 'test@besync.app' } as any);

      expect(mockAuthService.requestPasswordReset).toHaveBeenCalledWith('test@besync.app');
    });
  });

  describe('resetPassword', () => {
    it('should delegate to authService.resetPassword', async () => {
      mockAuthService.resetPassword.mockResolvedValue({ success: true });

      await controller.resetPassword({ token: 'reset-token', newPassword: 'NewP@ss123' } as any);

      expect(mockAuthService.resetPassword).toHaveBeenCalledWith('reset-token', 'NewP@ss123');
    });
  });

  describe('refresh', () => {
    it('should exchange the refresh token from the body (no access token needed)', async () => {
      const tokens = { token: 'new-jwt-token', refreshToken: 'new-refresh' };
      mockAuthService.refreshSession.mockResolvedValue(tokens);

      const result = await controller.refresh({ refreshToken: 'old-refresh-token-value-123' });

      expect(mockAuthService.refreshSession).toHaveBeenCalledWith('old-refresh-token-value-123');
      expect(result).toEqual(tokens);
    });

    it('is not behind the JWT guard (an expired access token must still be able to refresh)', () => {
      const guards = Reflect.getMetadata('__guards__', AuthController.prototype.refresh);
      expect(guards).toBeUndefined();
    });
  });

  describe('logoutAll', () => {
    it('should delegate to authService.logoutAll with the user ID', async () => {
      mockAuthService.logoutAll.mockResolvedValue({ success: true });

      await controller.logoutAll(mockReq);

      expect(mockAuthService.logoutAll).toHaveBeenCalledWith(mockUser.id);
    });
  });

  describe('linkSocial', () => {
    it('should link to the signed-in user, not to a user named in the body', async () => {
      const dto = { provider: 'google', idToken: 'id-token' };
      mockAuthService.linkSocial.mockResolvedValue({ success: true });

      await controller.linkSocial(mockReq, dto as any);

      expect(mockAuthService.linkSocial).toHaveBeenCalledWith(mockUser.id, dto);
    });
  });

  describe('me', () => {
    it('should delegate to authService.getCurrentUser', async () => {
      const expected = { ...mockUser, profile: { displayName: 'Test' } };
      mockAuthService.getCurrentUser.mockResolvedValue(expected);

      const result = await controller.me(mockReq);

      expect(mockAuthService.getCurrentUser).toHaveBeenCalledWith(mockUser.id);
      expect(result).toEqual(expected);
    });
  });

  describe('logout', () => {
    it('should delegate to authService.logout with user ID, JTI, session id and refresh token', async () => {
      mockAuthService.logout.mockResolvedValue({
        success: true,
        message: 'Logged out successfully',
      });

      const result = await controller.logout(mockReq, { refreshToken: 'refresh-token-value-1234' });

      expect(mockAuthService.logout).toHaveBeenCalledWith(mockUser.id, {
        jti: 'token-jti-123',
        sessionId: 'session-1',
        refreshToken: 'refresh-token-value-1234',
      });
      expect(result).toEqual({ success: true, message: 'Logged out successfully' });
    });

    it('works without a body', async () => {
      mockAuthService.logout.mockResolvedValue({ success: true });

      await controller.logout(mockReq, undefined as any);

      expect(mockAuthService.logout).toHaveBeenCalledWith(mockUser.id, {
        jti: 'token-jti-123',
        sessionId: 'session-1',
        refreshToken: undefined,
      });
    });
  });
});
