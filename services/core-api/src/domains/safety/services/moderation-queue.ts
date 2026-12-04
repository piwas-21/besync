/**
 * The admin moderation queue: UNDERAGE and SCAM reports first, then the rest, oldest first.
 *
 * @module Safety
 */

import type { PrismaService } from '../../../common/prisma/prisma.service';
import type { ListReportsQueryDto } from '../dto/safety.dto';

export const DEFAULT_PAGE_SIZE = 20;
export const PRIORITY_REASONS = ['UNDERAGE', 'SCAM'] as const;

export async function queryModerationQueue(prisma: PrismaService, query: ListReportsQueryDto) {
  const page = query.page ?? 1;
  const limit = query.limit ?? DEFAULT_PAGE_SIZE;
  const skip = (page - 1) * limit;
  const base = query.status ? { status: query.status } : {};
  const priorityWhere = { ...base, reason: { in: [...PRIORITY_REASONS] } };
  const normalWhere = { ...base, reason: { notIn: [...PRIORITY_REASONS] } };
  const orderBy = { createdAt: 'asc' as const };

  // One snapshot for the counts and the page, so meta.total always matches
  // the rows even while reports are being filed or reviewed.
  const { priorityCount, normalCount, priorityRows, normalRows } = await prisma.$transaction(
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
