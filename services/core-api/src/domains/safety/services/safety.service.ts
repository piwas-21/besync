/**
 * Safety Service
 *
 * Blocking, reporting and admin moderation.
 *
 * @module Safety
 */

import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SafetyEventsService } from './safety-events.service';
import {
  CreateBlockDto,
  CreateReportDto,
  ListReportsQueryDto,
  ModerationActionDto,
  UpdateReportDto,
} from '../dto/safety.dto';

const DEFAULT_PAGE_SIZE = 20;
const PRIORITY_REASONS = ['UNDERAGE', 'SCAM'] as const;

type TxClient = Pick<PrismaService, 'block' | 'match' | 'user' | 'report'>;

export interface BlockResponse {
  id: string;
  blockedUserId: string;
  createdAt: Date;
}

@Injectable()
export class SafetyService {
  private readonly logger = new Logger(SafetyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: SafetyEventsService,
  ) {}

  // ---------------------------------------------------------------- blocks

  /**
   * Block a user (idempotent). Any ACTIVE match between the pair becomes BLOCKED.
   */
  async blockUser(blockerId: string, dto: CreateBlockDto): Promise<BlockResponse> {
    const block = await this.createBlock(this.prisma, blockerId, dto.blockedUserId, dto.reason);
    this.events.emitUserBlocked({ blockerUserId: blockerId, blockedUserId: dto.blockedUserId });
    return block;
  }

  async unblockUser(blockerId: string, blockedUserId: string): Promise<void> {
    await this.prisma.block.deleteMany({
      where: { blockerUserId: blockerId, blockedUserId },
    });
  }

  async listBlocks(blockerId: string) {
    const blocks = await this.prisma.block.findMany({
      where: { blockerUserId: blockerId },
      orderBy: { createdAt: 'desc' },
      include: {
        blocked: { select: { profile: { select: { displayName: true } } } },
      },
    });

    return blocks.map((b) => ({
      blockedUserId: b.blockedUserId,
      displayName: b.blocked?.profile?.displayName ?? null,
      createdAt: b.createdAt,
    }));
  }

  // --------------------------------------------------------------- reports

  /**
   * Report a user. Also blocks them (idempotent).
   */
  async createReport(reporterId: string, dto: CreateReportDto) {
    if (reporterId === dto.reportedUserId) {
      throw new BadRequestException('You cannot report yourself');
    }
    await this.assertUserExists(dto.reportedUserId);

    if (dto.conversationId) {
      await this.assertConversationBetween(
        dto.conversationId,
        reporterId,
        dto.reportedUserId,
      );
    }

    // The Report model has no conversation column: keep the reference in the text.
    const description = [
      dto.description,
      dto.conversationId ? `[conversation:${dto.conversationId}]` : undefined,
    ]
      .filter(Boolean)
      .join('\n');

    const report = await this.prisma.$transaction(async (tx) => {
      const created = await tx.report.create({
        data: {
          reporterId,
          reportedId: dto.reportedUserId,
          reason: dto.reason,
          description: description || null,
        },
      });
      await this.createBlock(tx, reporterId, dto.reportedUserId, `Reported: ${dto.reason}`);
      return created;
    });
    this.events.emitUserBlocked({ blockerUserId: reporterId, blockedUserId: dto.reportedUserId });

    this.logger.log(`Report ${report.id} filed against ${dto.reportedUserId}`);
    return { id: report.id, status: report.status };
  }

  // ----------------------------------------------------------------- admin

  /**
   * Moderation queue: UNDERAGE and SCAM first, then oldest first.
   */
  async listReports(query: ListReportsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const skip = (page - 1) * limit;
    const base = query.status ? { status: query.status } : {};
    const priorityWhere = { ...base, reason: { in: [...PRIORITY_REASONS] } };
    const normalWhere = { ...base, reason: { notIn: [...PRIORITY_REASONS] } };
    const orderBy = { createdAt: 'asc' as const };

    const [priorityCount, normalCount] = await Promise.all([
      this.prisma.report.count({ where: priorityWhere }),
      this.prisma.report.count({ where: normalWhere }),
    ]);

    const priorityRows =
      skip < priorityCount
        ? await this.prisma.report.findMany({
            where: priorityWhere,
            orderBy,
            skip,
            take: limit,
          })
        : [];

    const remaining = limit - priorityRows.length;
    const normalRows =
      remaining > 0
        ? await this.prisma.report.findMany({
            where: normalWhere,
            orderBy,
            skip: Math.max(0, skip - priorityCount),
            take: remaining,
          })
        : [];

    return {
      data: [...priorityRows, ...normalRows],
      meta: { total: priorityCount + normalCount, page, limit },
    };
  }

  async updateReport(adminId: string, reportId: string, dto: UpdateReportDto) {
    const report = await this.prisma.report.findUnique({ where: { id: reportId } });
    if (!report) {
      throw new NotFoundException('Report not found');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.report.update({
        where: { id: reportId },
        data: {
          status: dto.status,
          reviewedAt: new Date(),
          reviewedBy: adminId,
        },
      });

      // Never downgrade: SUSPEND only affects ACTIVE accounts, BAN is final
      // (applies to ACTIVE/SUSPENDED) and DELETED accounts are never touched.
      if (dto.action === ModerationActionDto.SUSPEND) {
        await tx.user.updateMany({
          where: { id: report.reportedId, accountStatus: 'ACTIVE' },
          data: { accountStatus: 'SUSPENDED' },
        });
      } else if (dto.action === ModerationActionDto.BAN) {
        await tx.user.updateMany({
          where: { id: report.reportedId, accountStatus: { in: ['ACTIVE', 'SUSPENDED'] } },
          data: { accountStatus: 'BANNED' },
        });
      }
      return result;
    });

    if (dto.action === ModerationActionDto.SUSPEND || dto.action === ModerationActionDto.BAN) {
      this.logger.warn(`Admin ${adminId} applied ${dto.action} to ${report.reportedId}`);
    }

    return updated;
  }

  // --------------------------------------------------------------- helpers

  /**
   * Idempotent block creation. createMany+skipDuplicates (ON CONFLICT DO NOTHING)
   * is safe against concurrent duplicates, also inside a transaction where a
   * caught unique-violation would abort it.
   */
  private async createBlock(
    db: TxClient,
    blockerId: string,
    blockedUserId: string,
    reason?: string,
  ): Promise<BlockResponse> {
    if (blockerId === blockedUserId) {
      throw new BadRequestException('You cannot block yourself');
    }
    await this.assertUserExists(blockedUserId, db);

    await db.block.createMany({
      data: [{ blockerUserId: blockerId, blockedUserId, reason: reason ?? null }],
      skipDuplicates: true,
    });
    const block = await db.block.findUniqueOrThrow({
      where: {
        blockerUserId_blockedUserId: { blockerUserId: blockerId, blockedUserId },
      },
    });

    await db.match.updateMany({
      where: {
        status: 'ACTIVE',
        OR: [
          { user1Id: blockerId, user2Id: blockedUserId },
          { user1Id: blockedUserId, user2Id: blockerId },
        ],
      },
      data: { status: 'BLOCKED' },
    });

    return {
      id: block.id,
      blockedUserId: block.blockedUserId,
      createdAt: block.createdAt,
    };
  }

  private async assertUserExists(userId: string, db: TxClient = this.prisma): Promise<void> {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
  }

  private async assertConversationBetween(
    conversationId: string,
    userA: string,
    userB: string,
  ): Promise<void> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { match: true },
    });
    const ids = conversation ? [conversation.match.user1Id, conversation.match.user2Id] : [];
    if (!ids.includes(userA) || !ids.includes(userB)) {
      throw new BadRequestException('Conversation does not involve both users');
    }
  }
}
