/**
 * User Service
 *
 * User management operations
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { withDerivedPhotoVerified } from './photo-verification';

@Injectable()
export class UserService {
  // Account deletion is NOT here on purpose: it needs proof of recent authentication and runs
  // through GdprService.requestAccountDeletion (re-auth, rate limit, session revoke).
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { profile: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.sanitizeUser(user);
  }

  /** No password hash; photoVerified derived from the lead photo (see photo-verification.ts). */
  private async sanitizeUser(user: any) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, ...sanitized } = user;
    return withDerivedPhotoVerified(this.prisma, sanitized);
  }
}
