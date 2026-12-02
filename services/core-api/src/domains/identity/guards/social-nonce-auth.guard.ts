/**
 * Social Nonce Auth Guard
 *
 * `POST /auth/social/nonce` is public for `login` (there is no session yet) but a nonce for `link`
 * or `delete` is bound to the signed-in user, so those purposes need a valid access token.
 * Anything that is not exactly `login` (including a missing or invalid purpose) goes through
 * JwtAuthGuard, so an anonymous caller can only ever get a login nonce.
 *
 * @module Identity/Auth
 */

import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { SocialPurpose } from '../dto/social-login.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

@Injectable()
export class SocialNonceAuthGuard implements CanActivate {
  constructor(private readonly jwtGuard: JwtAuthGuard) {}

  canActivate(context: ExecutionContext): ReturnType<JwtAuthGuard['canActivate']> {
    const request = context.switchToHttp().getRequest<{ body?: { purpose?: unknown } }>();
    if (request.body?.purpose === SocialPurpose.LOGIN) return true;
    return this.jwtGuard.canActivate(context);
  }
}
