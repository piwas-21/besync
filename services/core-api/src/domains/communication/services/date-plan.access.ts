/**
 * Participant checks and plan lookups of the date plan service (T-071). A plain class owned by
 * the service (not a Nest provider).
 *
 * @module Communication/DatePlanner
 */

import { NotFoundException } from '@nestjs/common';
import type { DatePlan } from '../../../../prisma/generated/prisma/client';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import { CONVERSATION_CLOSED } from './chat.service';
import type { DatePlanView } from '../dto';
import { conflict, toDatePlanView } from './date-plan.shared';

const CONVERSATION_NOT_FOUND = 'Conversation not found';

export class DatePlanAccess {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The caller must be a participant of an ACTIVE conversation with no block and two ACTIVE
   * accounts. Returns the other participant. Foreign, unknown, blocked and inactive all look the
   * same (404); a conversation closed kindly is 409.
   */
  async assertParticipant(userId: string, conversationId: string): Promise<string> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { match: { select: { user1Id: true, user2Id: true, status: true } } },
    });
    const match = conversation?.match;
    if (!match || (match.user1Id !== userId && match.user2Id !== userId)) {
      throw new NotFoundException(CONVERSATION_NOT_FOUND);
    }
    const otherUserId = match.user1Id === userId ? match.user2Id : match.user1Id;

    if (match.status === 'UNMATCHED') {
      throw conflict('This conversation was closed', CONVERSATION_CLOSED);
    }
    if (match.status !== 'ACTIVE') {
      throw new NotFoundException(CONVERSATION_NOT_FOUND);
    }
    const [block, users] = await Promise.all([
      this.prisma.block.findFirst({
        where: {
          OR: [
            { blockerUserId: userId, blockedUserId: otherUserId },
            { blockerUserId: otherUserId, blockedUserId: userId },
          ],
        },
        select: { id: true },
      }),
      this.prisma.user.findMany({
        where: { id: { in: [userId, otherUserId] } },
        select: { id: true, accountStatus: true },
      }),
    ]);
    if (block || users.length !== 2 || users.some((u) => u.accountStatus !== 'ACTIVE')) {
      throw new NotFoundException(CONVERSATION_NOT_FOUND);
    }
    return otherUserId;
  }

  async findPlan(conversationId: string, planId: string): Promise<DatePlan> {
    const plan = await this.prisma.datePlan.findFirst({ where: { id: planId, conversationId } });
    if (!plan) throw new NotFoundException('Date plan not found');
    return plan;
  }

  /** The plan with only the caller's own check-in loaded. */
  async ownView(userId: string, planId: string): Promise<DatePlanView> {
    const plan = await this.prisma.datePlan.findUniqueOrThrow({
      where: { id: planId },
      include: { checkIns: { where: { userId }, take: 1 } },
    });
    return toDatePlanView(plan, true);
  }
}
