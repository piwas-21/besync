/**
 * DTO Validation Tests
 *
 * R4: Tests ensuring all DTOs properly validate input using class-validator.
 */

import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { RegisterDto } from './domains/identity/dto/register.dto';
import { LoginDto } from './domains/identity/dto/login.dto';
import { SocialLoginDto } from './domains/identity/dto/social-login.dto';
import { RecordConsentDto } from './domains/identity/dto/gdpr.dto';
import { LikeProfileDto, PassProfileDto } from './domains/connection/dto/discovery.dto';

// Helper to create typed DTO instance for validation
function createDto<T extends object>(
  cls: new (...args: any[]) => T,
  data: Record<string, unknown>
): T {
  return plainToInstance(cls, data);
}

describe('DTO Validation', () => {
  // ============================================
  // RegisterDto
  // ============================================
  describe('RegisterDto', () => {
    it('should pass with valid data', async () => {
      const dto = createDto(RegisterDto, {
        email: 'test@besync.app',
        password: 'SecureP@ss123',
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('should fail with invalid email', async () => {
      const dto = createDto(RegisterDto, {
        email: 'not-an-email',
        password: 'SecureP@ss123',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0]?.property).toBe('email');
    });

    it('should fail with empty password', async () => {
      const dto = createDto(RegisterDto, {
        email: 'test@besync.app',
        password: '',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should fail with short password', async () => {
      const dto = createDto(RegisterDto, {
        email: 'test@besync.app',
        password: '123',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  // ============================================
  // LoginDto
  // ============================================
  describe('LoginDto', () => {
    it('should pass with valid credentials', async () => {
      const dto = createDto(LoginDto, {
        email: 'test@besync.app',
        password: 'SecureP@ss123',
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('should fail with missing email', async () => {
      const dto = createDto(LoginDto, {
        password: 'SecureP@ss123',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  // ============================================
  // SocialLoginDto
  // ============================================
  describe('SocialLoginDto', () => {
    it('should pass with valid Google login', async () => {
      const dto = createDto(SocialLoginDto, {
        provider: 'google',
        idToken: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.test',
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('should pass with valid Apple login', async () => {
      const dto = createDto(SocialLoginDto, {
        provider: 'apple',
        idToken: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.test',
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('should fail with invalid provider', async () => {
      const dto = createDto(SocialLoginDto, {
        provider: 'FACEBOOK',
        token: 'some-token',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should fail with missing idToken', async () => {
      const dto = createDto(SocialLoginDto, {
        provider: 'google',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  // ============================================
  // RecordConsentDto
  // ============================================
  describe('RecordConsentDto', () => {
    it('should pass with all required consents', async () => {
      const dto = createDto(RecordConsentDto, {
        privacyPolicy: true,
        termsOfService: true,
        dataProcessing: true,
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('should pass with optional marketing consent', async () => {
      const dto = createDto(RecordConsentDto, {
        privacyPolicy: true,
        termsOfService: true,
        dataProcessing: true,
        marketingEmails: true,
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('should fail with missing privacyPolicy', async () => {
      const dto = createDto(RecordConsentDto, {
        termsOfService: true,
        dataProcessing: true,
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should fail with non-boolean values', async () => {
      const dto = createDto(RecordConsentDto, {
        privacyPolicy: 'yes',
        termsOfService: 1,
        dataProcessing: true,
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  // ============================================
  // LikeProfileDto
  // ============================================
  describe('LikeProfileDto', () => {
    it('should pass with valid toUserId', async () => {
      const dto = createDto(LikeProfileDto as any, {
        toUserId: '123e4567-e89b-12d3-a456-426614174000',
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('should fail with missing toUserId', async () => {
      const dto = createDto(LikeProfileDto as any, {});
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  // ============================================
  // PassProfileDto
  // ============================================
  describe('PassProfileDto', () => {
    it('should pass with valid toUserId', async () => {
      const dto = createDto(PassProfileDto as any, {
        toUserId: '123e4567-e89b-12d3-a456-426614174000',
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('should fail with missing toUserId', async () => {
      const dto = createDto(PassProfileDto as any, {});
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should fail with a toUserId that is not a UUID', async () => {
      const dto = createDto(PassProfileDto, { toUserId: 'x'.repeat(500) });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should lowercase an uppercase UUID', async () => {
      const dto = createDto(PassProfileDto, {
        toUserId: '123E4567-E89B-12D3-A456-426614174000',
      });
      expect(await validate(dto)).toHaveLength(0);
      expect(dto.toUserId).toBe('123e4567-e89b-12d3-a456-426614174000');
    });
  });
});
