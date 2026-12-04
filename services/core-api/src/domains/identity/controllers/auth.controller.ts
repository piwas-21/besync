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
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from '../services/auth.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../types/authenticated-request';
import { RegisterDto } from '../dto/register.dto';
import { LoginDto } from '../dto/login.dto';
import { VerifyEmailDto, ResendVerificationDto } from '../dto/verify-email.dto';
import { RequestPasswordResetDto, ResetPasswordDto } from '../dto/password-reset.dto';
import { SocialLoginDto, SocialNonceDto, SocialPurpose } from '../dto/social-login.dto';
import { asPromise } from '../../../common/async/as-promise';
import { SocialNonceAuthGuard } from '../guards/social-nonce-auth.guard';
import { SocialReplayGuard } from '../services/social-replay-guard.service';
import { RefreshTokenDto, LogoutDto } from '../dto/refresh-token.dto';
import * as docs from './auth.controller.docs';

@ApiTags('Identity')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly replayGuard: SocialReplayGuard
  ) {}

  @Post('register')
  @docs.ApiRegisterDocs()
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @docs.ApiLoginDocs()
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    // Client IP (honours TRUST_PROXY) keys the per-account lockout
    return this.authService.login(dto, ip);
  }

  @Post('social')
  @HttpCode(HttpStatus.OK)
  @docs.ApiSocialLoginDocs()
  socialLogin(@Body() dto: SocialLoginDto) {
    return this.authService.socialLogin(dto);
  }

  @Post('social/nonce')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SocialNonceAuthGuard)
  @docs.ApiSocialNonceDocs()
  socialNonce(@Request() req: Partial<AuthenticatedRequest>, @Body() dto: SocialNonceDto) {
    return asPromise(() => {
      if (dto.purpose === SocialPurpose.LOGIN) return this.replayGuard.issueNonce(dto.purpose);
      // SocialNonceAuthGuard authenticated the caller; never issue a link / delete nonce without it.
      if (!req.user?.sub) {
        throw new UnauthorizedException();
      }
      return this.replayGuard.issueNonce(dto.purpose, req.user.sub);
    });
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @docs.ApiVerifyEmailDocs()
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @docs.ApiResendVerificationDocs()
  resendVerification(@Body() dto: ResendVerificationDto) {
    return this.authService.resendVerificationEmail(dto.email);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @docs.ApiForgotPasswordDocs()
  forgotPassword(@Body() dto: RequestPasswordResetDto) {
    return this.authService.requestPasswordReset(dto.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @docs.ApiResetPasswordDocs()
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.newPassword);
  }

  @Post('social/link')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @docs.ApiLinkSocialDocs()
  linkSocial(@Request() req: AuthenticatedRequest, @Body() dto: SocialLoginDto) {
    return this.authService.linkSocial(req.user.sub, dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @docs.ApiRefreshDocs()
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshSession(dto.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @docs.ApiMeDocs()
  me(@Request() req: AuthenticatedRequest) {
    return this.authService.getCurrentUser(req.user.sub);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @docs.ApiLogoutDocs()
  logout(@Request() req: AuthenticatedRequest, @Body() dto: LogoutDto) {
    return this.authService.logout(req.user.sub, {
      jti: req.user.jti,
      sessionId: req.user.sid,
      refreshToken: dto?.refreshToken,
    });
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @docs.ApiLogoutAllDocs()
  logoutAll(@Request() req: AuthenticatedRequest) {
    return this.authService.logoutAll(req.user.sub);
  }
}
