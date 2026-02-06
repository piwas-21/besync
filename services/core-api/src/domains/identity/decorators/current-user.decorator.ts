/**
 * CurrentUser Decorator
 *
 * Extracts the current authenticated user from the request.
 * Works with JwtAuthGuard which attaches user to request.
 *
 * Usage:
 *   @CurrentUser() user: JwtPayload           // Full user object
 *   @CurrentUser('id') userId: string          // Just the user ID
 *   @CurrentUser('email') email: string        // Just the email
 */

import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface JwtPayload {
  id: string;
  email: string;
  sub?: string;
  iat?: number;
  exp?: number;
}

export const CurrentUser = createParamDecorator(
  (data: keyof JwtPayload | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as JwtPayload;

    if (!user) {
      return null;
    }

    return data ? user[data] : user;
  },
);
