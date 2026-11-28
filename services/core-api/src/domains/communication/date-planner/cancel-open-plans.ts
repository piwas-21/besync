/**
 * Silent cancellation of a conversation's open date plans (T-071).
 *
 * Used when a conversation is closed kindly or one of the two blocks the other: no system message,
 * no socket event. The plan becomes CANCELLED, every check-in of it is removed and the evenings the
 * two had shared are dropped. Works on a transaction client or the plain Prisma client.
 *
 * @module Communication/DatePlanner
 */

import type { Prisma } from '../../../../prisma/generated/prisma/client';

type Db = Pick<Prisma.TransactionClient, 'datePlan' | 'dateCheckIn' | 'dateAvailability'>;

export const OPEN_PLAN_STATES = ['PROPOSED', 'CONFIRMED'] as const;

export async function cancelOpenDatePlans(
  db: Db,
  where: { conversationId: string } | { conversationIds: string[] }
): Promise<void> {
  const conversationFilter =
    'conversationId' in where ? where.conversationId : { in: where.conversationIds };

  const open = await db.datePlan.findMany({
    where: { conversationId: conversationFilter, state: { in: [...OPEN_PLAN_STATES] } },
    select: { id: true },
  });
  if (open.length > 0) {
    const planIds = open.map((p) => p.id);
    await db.datePlan.updateMany({
      where: { id: { in: planIds }, state: { in: [...OPEN_PLAN_STATES] } },
      data: { state: 'CANCELLED' },
    });
    await db.dateCheckIn.deleteMany({ where: { planId: { in: planIds } } });
  }
  await db.dateAvailability.deleteMany({ where: { conversationId: conversationFilter } });
}
