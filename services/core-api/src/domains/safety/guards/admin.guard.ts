/**
 * Admin Guard
 *
 * Use after JwtAuthGuard. Grants access only if the authenticated user's id
 * is listed in env ADMIN_USER_IDS (comma-separated). Unset/empty => nobody.
 */

import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const userId: string | undefined = request.user?.id ?? request.user?.sub;

    const raw = this.config.get<string>('ADMIN_USER_IDS') ?? '';
    const adminIds = raw
      .split(',')
      .map((id) => id.trim())
      .filter((id) => id.length > 0);

    if (!userId || !adminIds.includes(userId)) {
      throw new ForbiddenException('Admin access required');
    }
    return true;
  }
}
