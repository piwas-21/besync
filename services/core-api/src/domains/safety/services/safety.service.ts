/**
 * Safety Service
 *
 * Blocking, reporting and admin moderation.
 *
 * @module Safety
 */

import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SafetyEventsService } from './safety-events.service';
import {
  CreateBlockDto,
  CreateReportDto,
  ListMyReportsQueryDto,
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

/** What the reporter sees; never the raw moderation state, sanction or notes. */
export type ReportUserStatus = 'received' | 'in_review' | 'reviewed' | 'action_taken';

export interface MyReportItem {
  id: string;
  createdAt: Date;
  reason: string;
  status: ReportUserStatus;
  reviewedAt: Date | null;
  /** Display name the reporter already saw; null when the reported account is deleted. */
  reportedName: string | null;
}

/** Only a review that really changed the account counts as action taken. */
function userStatus(status: string, action: string | null): ReportUserStatus {
  if (status === 'REVIEWING') return 'in_review';
  if (status === 'RESOLVED' || status === 'DISMISSED') {
    return action && action !== 'NONE' ? 'action_taken' : 'reviewed';
  }
  return 'received';
}

/** Blocks returned by GET /safety/blocks when the client sends no limit. */
export const DEFAULT_BLOCKS_LIMIT = 200;

@Injectable()
export class SafetyService {
  private readonly logger = new Logger(SafetyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: SafetyEventsService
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

  async listBlocks(blockerId: string, limit: number = DEFAULT_BLOCKS_LIMIT) {
    const blocks = await this.prisma.block.findMany({
      where: { blockerUserId: blockerId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        blocked: { select: { profile: { select: { displayName: true } } } },
      },
    });

    if (blocks.length >= limit) {
      // The list was cut at the limit; no paging yet (decision 2026-11-28). No user id in the log.
      this.logger.warn(
        `listBlocks hit its limit (${limit}); the blocked-users list may be truncated`
      );
    }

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
      await this.assertConversationBetween(dto.conversationId, reporterId, dto.reportedUserId);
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

  /**
   * The caller's own reports, newest first. Scoped by reporterId only, so one user never sees
   * another's reports. Only a coarse status and the reported person's display name are exposed:
   * no photo (URLs can expire or point at removed media), no account state, sanction or notes.
   * The name is dropped when the account is deleted; suspended and banned accounts keep it so
   * a vanishing name cannot reveal a sanction.
   */
  async listMyReports(reporterId: string, query: ListMyReportsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const where = { reporterId };
    const [total, rows] = await Promise.all([
      this.prisma.report.count({ where }),
      this.prisma.report.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          createdAt: true,
          reason: true,
          status: true,
          reviewedAt: true,
          action: true,
          reported: {
            select: { accountStatus: true, profile: { select: { displayName: true } } },
          },
        },
      }),
    ]);

    const data: MyReportItem[] = rows.map((r) => {
      const deleted = !r.reported || r.reported.accountStatus === 'DELETED';
      return {
        id: r.id,
        createdAt: r.createdAt,
        reason: r.reason,
        status: userStatus(r.status, r.action),
        reviewedAt: r.status === 'RESOLVED' || r.status === 'DISMISSED' ? r.reviewedAt : null,
        reportedName: deleted ? null : (r.reported?.profile?.displayName ?? null),
      };
    });
    return { data, meta: { total, page, limit } };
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

    // One snapshot for the counts and the page, so meta.total always matches
    // the rows even while reports are being filed or reviewed.
    const { priorityCount, normalCount, priorityRows, normalRows } = await this.prisma.$transaction(
      async (tx) => {
        const [pCount, nCount] = await Promise.all([
          tx.report.count({ where: priorityWhere }),
          tx.report.count({ where: normalWhere }),
        ]);

        const pRows =
          skip < pCount
            ? await tx.report.findMany({ where: priorityWhere, orderBy, skip, take: limit })
            : [];

        const remaining = limit - pRows.length;
        const nRows =
          remaining > 0
            ? await tx.report.findMany({
                where: normalWhere,
                orderBy,
                skip: Math.max(0, skip - pCount),
                take: remaining,
              })
            : [];

        return {
          priorityCount: pCount,
          normalCount: nCount,
          priorityRows: pRows,
          normalRows: nRows,
        };
      },
      { isolationLevel: 'RepeatableRead' }
    );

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

    const { updated, restrictedTo } = await this.prisma.$transaction(async (tx) => {
      let restricted: 'SUSPENDED' | 'BANNED' | null = null;
      // Never downgrade: SUSPEND only affects ACTIVE accounts, BAN is final
      // (applies to ACTIVE/SUSPENDED) and DELETED accounts are never touched.
      if (dto.action === ModerationActionDto.SUSPEND) {
        const changed = await tx.user.updateMany({
          where: { id: report.reportedId, accountStatus: 'ACTIVE' },
          data: { accountStatus: 'SUSPENDED' },
        });
        if ((changed?.count ?? 0) > 0) restricted = 'SUSPENDED';
      } else if (dto.action === ModerationActionDto.BAN) {
        const changed = await tx.user.updateMany({
          where: { id: report.reportedId, accountStatus: { in: ['ACTIVE', 'SUSPENDED'] } },
          data: { accountStatus: 'BANNED' },
        });
        if ((changed?.count ?? 0) > 0) restricted = 'BANNED';
      }

      // Record what really happened. When this call changed nothing, keep an earlier sanction
      // (for example SUSPEND set while REVIEWING) instead of overwriting it with NONE.
      const action = restricted
        ? restricted === 'BANNED'
          ? 'BAN'
          : 'SUSPEND'
        : (report.action ?? 'NONE');
      const result = await tx.report.update({
        where: { id: reportId },
        data: {
          status: dto.status,
          reviewedAt: new Date(),
          reviewedBy: adminId,
          action,
        },
      });
      return { updated: result, restrictedTo: restricted };
    });

    // Cut the user's live sockets now; HTTP is already refused by the JWT strategy.
    if (restrictedTo) {
      this.events.emitUserRestricted({ userId: report.reportedId, status: restrictedTo });
    }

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
    reason?: string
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
        // A closed-kindly (UNMATCHED) chat is blocked too, so unblocking never re-exposes it
        status: { in: ['ACTIVE', 'UNMATCHED'] },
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
    userB: string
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
