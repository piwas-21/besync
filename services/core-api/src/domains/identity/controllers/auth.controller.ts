/**
 * Authentication Controller
 *
 * Endpoints for user registration, login, token refresh, and email verification
 *
 * @module Identity/Auth
 */

import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Ip,
  UseGuards,
  Get,
  Request,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { AuthService } from '../services/auth.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../types/authenticated-request';
import { RegisterDto } from '../dto/register.dto';
import { LoginDto } from '../dto/login.dto';
import { VerifyEmailDto, ResendVerificationDto } from '../dto/verify-email.dto';
import { RequestPasswordResetDto, ResetPasswordDto } from '../dto/password-reset.dto';
import { SocialLoginDto, SocialNonceDto, SocialPurpose } from '../dto/social-login.dto';
import { SocialNonceAuthGuard } from '../guards/social-nonce-auth.guard';
import { SocialReplayGuard } from '../services/social-replay-guard.service';
import { RefreshTokenDto, LogoutDto } from '../dto/refresh-token.dto';

@ApiTags('Identity')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly replayGuard: SocialReplayGuard
  ) {}

  @Post('register')
  @ApiOperation({ summary: 'Register a new user' })
  @ApiResponse({ status: 201, description: 'User registered successfully' })
  @ApiResponse({
    status: 400,
    description: 'Validation failed, or the account could not be created',
  })
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login and get access token' })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(@Body() dto: LoginDto, @Ip() ip: string) {
    // Client IP (honours TRUST_PROXY) keys the per-account lockout
    return this.authService.login(dto, ip);
  }

  @Post('social')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login/register via social provider (Google, Apple)' })
  @ApiResponse({ status: 200, description: 'Social login successful' })
  @ApiResponse({ status: 401, description: 'Invalid social token' })
  async socialLogin(@Body() dto: SocialLoginDto) {
    return this.authService.socialLogin(dto);
  }

  @Post('social/nonce')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SocialNonceAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get a single-use nonce for a social sign-in',
    description:
      'Ask for a nonce, hand it to Google / Apple when signing in, then send it again with the ' +
      'token (field `nonce`). Valid for 5 minutes and one use. Purpose `login` is public; `link` and ' +
      '`delete` need the access token and are bound to that user.',
  })
  @ApiResponse({ status: 200, description: '{ nonce, expiresIn } (expiresIn in seconds)' })
  @ApiResponse({ status: 401, description: 'link / delete without a valid access token' })
  @ApiResponse({ status: 503, description: 'Cannot issue nonces safely right now (Redis down)' })
  async socialNonce(@Request() req: Partial<AuthenticatedRequest>, @Body() dto: SocialNonceDto) {
    if (dto.purpose === SocialPurpose.LOGIN) {
      return this.replayGuard.issueNonce(dto.purpose);
    }
    // SocialNonceAuthGuard authenticated the caller; never issue a link / delete nonce without it.
    if (!req.user?.sub) {
      throw new UnauthorizedException();
    }
    return this.replayGuard.issueNonce(dto.purpose, req.user.sub);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify email address with token' })
  @ApiResponse({ status: 200, description: 'Email verified successfully' })
  @ApiResponse({ status: 400, description: 'Invalid or expired token' })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend email verification link' })
  @ApiResponse({ status: 200, description: 'Verification email sent (if user exists)' })
  @ApiResponse({ status: 400, description: 'Rate limit exceeded or already verified' })
  async resendVerification(@Body() dto: ResendVerificationDto) {
    return this.authService.resendVerificationEmail(dto.email);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset link' })
  @ApiResponse({ status: 200, description: 'Reset email sent (if user exists)' })
  async forgotPassword(@Body() dto: RequestPasswordResetDto) {
    return this.authService.requestPasswordReset(dto.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password with token' })
  @ApiResponse({ status: 200, description: 'Password reset successfully' })
  @ApiResponse({ status: 400, description: 'Invalid or expired token' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.newPassword);
  }

  @Post('social/link')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Link a Google / Apple identity to the signed-in account' })
  @ApiResponse({ status: 409, description: 'Identity already linked to another account' })
  async linkSocial(@Request() req: AuthenticatedRequest, @Body() dto: SocialLoginDto) {
    return this.authService.linkSocial(req.user.sub, dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Exchange a refresh token for a new access + refresh token (rotation)' })
  @ApiResponse({
    status: 200,
    description: 'New token pair; the presented refresh token is revoked',
  })
  @ApiResponse({ status: 401, description: 'Invalid, expired or reused refresh token' })
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshSession(dto.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user' })
  async me(@Request() req: AuthenticatedRequest) {
    return this.authService.getCurrentUser(req.user.sub);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout: revoke this session (refresh token + access token)' })
  async logout(@Request() req: AuthenticatedRequest, @Body() dto: LogoutDto) {
    return this.authService.logout(req.user.sub, {
      jti: req.user.jti,
      sessionId: req.user.sid,
      refreshToken: dto?.refreshToken,
    });
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Log out everywhere: revoke every session of this account' })
  async logoutAll(@Request() req: AuthenticatedRequest) {
    return this.authService.logoutAll(req.user.sub);
  }
}
