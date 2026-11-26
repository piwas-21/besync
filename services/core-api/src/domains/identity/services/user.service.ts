/**
 * User Service
 * 
 * User management operations
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { AuthService } from './auth.service';
import { withDerivedPhotoVerified } from './photo-verification';

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
  ) {}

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

  async softDelete(id: string) {
    // GDPR compliant soft delete AND end every session (tokenVersion bump, refresh tokens
    // revoked, open sockets closed) in ONE transaction: if the revoke fails, so does the deletion.
    await this.authService.revokeAllSessions(id, [
      this.prisma.user.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          accountStatus: 'DELETED',
        },
      }),
    ]);

    return { success: true, message: 'Account scheduled for deletion' };
  }

  /** No password hash; photoVerified derived from the lead photo (see photo-verification.ts). */
  private async sanitizeUser(user: any) {
    const { passwordHash, ...sanitized } = user;
    return withDerivedPhotoVerified(this.prisma, sanitized);
  }
}
