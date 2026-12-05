/**
 * Swagger metadata for the auth controller routes (summaries, descriptions, responses).
 *
 * @module Identity/Auth
 */

import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';

export const ApiRegisterDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Register a new user' }),
    ApiResponse({ status: 201, description: 'User registered successfully' }),
    ApiResponse({
      status: 400,
      description: 'Validation failed, or the account could not be created',
    })
  );

export const ApiLoginDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Login and get access token' }),
    ApiResponse({ status: 200, description: 'Login successful' }),
    ApiResponse({ status: 401, description: 'Invalid credentials' })
  );

export const ApiSocialLoginDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Login/register via social provider (Google, Apple)' }),
    ApiResponse({ status: 200, description: 'Social login successful' }),
    ApiResponse({ status: 401, description: 'Invalid social token' })
  );

export const ApiSocialNonceDocs = () =>
  applyDecorators(
    ApiBearerAuth(),
    ApiOperation({
      summary: 'Get a single-use nonce for a social sign-in',
      description:
        'Ask for a nonce, hand it to Google / Apple when signing in, then send it again with the ' +
        'token (field `nonce`). Valid for 5 minutes and one use. Purpose `login` is public; `link` and ' +
        '`delete` need the access token and are bound to that user.',
    }),
    ApiResponse({ status: 200, description: '{ nonce, expiresIn } (expiresIn in seconds)' }),
    ApiResponse({ status: 401, description: 'link / delete without a valid access token' }),
    ApiResponse({ status: 503, description: 'Cannot issue nonces safely right now (Redis down)' })
  );

export const ApiVerifyEmailDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Verify email address with token' }),
    ApiResponse({ status: 200, description: 'Email verified successfully' }),
    ApiResponse({ status: 400, description: 'Invalid or expired token' })
  );

export const ApiRefreshDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Exchange a refresh token for a new access + refresh token (rotation)',
    }),
    ApiResponse({
      status: 200,
      description: 'New token pair; the presented refresh token is revoked',
    }),
    ApiResponse({ status: 401, description: 'Invalid, expired or reused refresh token' })
  );

export const ApiResendVerificationDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Resend email verification link' }),
    ApiResponse({ status: 200, description: 'Verification email sent (if user exists)' }),
    ApiResponse({ status: 400, description: 'Rate limit exceeded or already verified' })
  );

export const ApiForgotPasswordDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Request password reset link' }),
    ApiResponse({ status: 200, description: 'Reset email sent (if user exists)' })
  );

export const ApiResetPasswordDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Reset password with token' }),
    ApiResponse({ status: 200, description: 'Password reset successfully' }),
    ApiResponse({ status: 400, description: 'Invalid or expired token' })
  );

export const ApiLinkSocialDocs = () =>
  applyDecorators(
    ApiBearerAuth(),
    ApiOperation({ summary: 'Link a Google / Apple identity to the signed-in account' }),
    ApiResponse({ status: 409, description: 'Identity already linked to another account' })
  );

export const ApiMeDocs = () =>
  applyDecorators(ApiBearerAuth(), ApiOperation({ summary: 'Get current user' }));

export const ApiLogoutDocs = () =>
  applyDecorators(
    ApiBearerAuth(),
    ApiOperation({ summary: 'Logout: revoke this session (refresh token + access token)' })
  );

export const ApiLogoutAllDocs = () =>
  applyDecorators(
    ApiBearerAuth(),
    ApiOperation({ summary: 'Log out everywhere: revoke every session of this account' })
  );
