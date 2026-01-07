/**
 * User Service
 * 
 * User management operations
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';

@Injectable()
export class UserService {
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

  async softDelete(id: string) {
    // GDPR compliant soft delete
    await this.prisma.user.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        accountStatus: 'DELETED',
      },
    });

    return { success: true, message: 'Account scheduled for deletion' };
  }

  private sanitizeUser(user: any) {
    const { passwordHash, ...sanitized } = user;
    return sanitized;
  }
}
