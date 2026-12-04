import { asPromise } from '../../../common/async/as-promise';
/**
 * Test harness for the date planner: a small in-memory stand-in for the Prisma models it touches,
 * so the specs exercise real service logic (overlap, replace, compare-and-set) without a database.
 * Test-only; never import from production code.
 */

export const ME = '11111111-1111-4111-8111-111111111111';
export const OTHER = '22222222-2222-4222-8222-222222222222';
export const STRANGER = '33333333-3333-4333-8333-333333333333';
export const CONV = '44444444-4444-4444-8444-444444444444';
/** 2026-12-05 11:00 in Amsterdam. */
export const NOW = new Date('2026-12-05T10:00:00Z');

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;

function same(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

function time(value: unknown): number {
  return value instanceof Date ? value.getTime() : Number(value);
}

function matches(row: Row, where: Where = {}): boolean {
  return Object.entries(where).every(([key, expected]) => {
    const actual = row[key];
    if (expected && typeof expected === 'object' && !(expected instanceof Date)) {
      const cond = expected as Record<string, unknown>;
      if ('in' in cond) return (cond.in as unknown[]).some((v) => same(v, actual));
      if ('not' in cond) return !same(cond.not, actual);
      let ok = true;
      if ('gte' in cond) ok &&= time(actual) >= time(cond.gte);
      if ('lte' in cond) ok &&= time(actual) <= time(cond.lte);
      if ('lt' in cond) ok &&= time(actual) < time(cond.lt);
      return ok;
    }
    return same(actual, expected);
  });
}

class Table {
  rows: Row[] = [];
  constructor(
    private readonly clock: { now: Date },
    private readonly prefix: string
  ) {}

  private seq = 0;

  add(data: Row): Row {
    this.seq += 1;
    const row = {
      id: `${this.prefix}-${this.seq}`,
      createdAt: this.clock.now,
      updatedAt: this.clock.now,
      ...data,
    };
    this.rows.push(row);
    return row;
  }

  find(where?: Where): Row[] {
    return this.rows.filter((r) => matches(r, where));
  }
}

export function createPlannerHarness(
  options: { status?: string; accountStatus?: string; blocked?: boolean } = {}
) {
  const clock = { now: NOW };
  const availability = new Table(clock, 'av');
  const plans = new Table(clock, 'plan');
  const checkIns = new Table(clock, 'ci');
  const messages = new Table(clock, 'msg');
  const state = {
    status: options.status ?? 'ACTIVE',
    accountStatus: options.accountStatus ?? 'ACTIVE',
    blocked: options.blocked ?? false,
  };

  const withCheckIns = (plan: Row, include?: { checkIns?: { where?: Where; take?: number } }) =>
    include?.checkIns
      ? {
          ...plan,
          checkIns: checkIns
            .find({ ...include.checkIns.where, planId: plan.id })
            .slice(0, include.checkIns.take ?? Infinity),
        }
      : plan;

  const self: { prisma?: unknown } = {};
  const prisma = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    $executeRaw: jest.fn().mockResolvedValue(0),
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => asPromise(() => fn(self.prisma))),
    conversation: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        asPromise(() =>
          where.id === CONV
            ? { match: { user1Id: ME, user2Id: OTHER, status: state.status } }
            : null
        )
      ),
      findMany: jest.fn().mockResolvedValue([{ id: CONV }]),
      update: jest.fn().mockResolvedValue({}),
    },
    block: {
      findFirst: jest.fn(() => asPromise(() => (state.blocked ? { id: 'block-1' } : null))),
    },
    user: {
      findMany: jest.fn(() =>
        asPromise(() => [
          { id: ME, accountStatus: 'ACTIVE' },
          { id: OTHER, accountStatus: state.accountStatus },
        ])
      ),
    },
    message: {
      create: jest.fn(({ data }: { data: Row }) =>
        asPromise(() => ({
          isVoiceNote: false,
          isRead: false,
          systemKey: null,
          systemRef: null,
          systemReason: null,
          ...messages.add(data),
        }))
      ),
    },
    dateAvailability: {
      findMany: jest.fn(({ where }: { where: Where }) =>
        asPromise(() =>
          // The service asks for date order
          availability.find(where).sort((x, y) => time(x.date) - time(y.date))
        )
      ),
      deleteMany: jest.fn(({ where }: { where: Where }) =>
        asPromise(() => {
          const gone = availability.find(where);
          availability.rows = availability.rows.filter((r) => !gone.includes(r));
          return { count: gone.length };
        })
      ),
      createMany: jest.fn(({ data }: { data: Row[] }) =>
        asPromise(() => {
          data.forEach((d) => availability.add(d));
          return { count: data.length };
        })
      ),
    },
    datePlan: {
      findMany: jest.fn(({ where }: { where: Where }) => asPromise(() => plans.find(where))),
      findFirst: jest.fn(
        ({ where, include }: { where: Where; include?: Parameters<typeof withCheckIns>[1] }) =>
          asPromise(() => {
            const found = plans
              .find(where)
              .sort((a, b) => time(b.createdAt) - time(a.createdAt))[0];
            return found ? withCheckIns(found, include) : null;
          })
      ),
      findUniqueOrThrow: jest.fn(
        ({
          where,
          include,
        }: {
          where: { id: string };
          include?: Parameters<typeof withCheckIns>[1];
        }) =>
          asPromise(() => {
            const found = plans.find({ id: where.id })[0];
            if (!found) throw new Error('not found');
            return withCheckIns(found, include);
          })
      ),
      create: jest.fn(({ data }: { data: Row }) =>
        asPromise(() =>
          plans.add({
            state: 'PROPOSED',
            note: null,
            cancelReasonKey: null,
            cancelledBy: null,
            ...data,
          })
        )
      ),
      updateMany: jest.fn(({ where, data }: { where: Where; data: Row }) =>
        asPromise(() => {
          const hit = plans.find(where);
          hit.forEach((r) => Object.assign(r, data));
          return { count: hit.length };
        })
      ),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    dateCheckIn: {
      findMany: jest.fn(({ where }: { where: Where }) => asPromise(() => checkIns.find(where))),
      deleteMany: jest.fn(({ where }: { where: Where }) =>
        asPromise(() => {
          const gone = checkIns.find(where);
          checkIns.rows = checkIns.rows.filter((r) => !gone.includes(r));
          return { count: gone.length };
        })
      ),
      upsert: jest.fn(
        ({
          where,
          create,
          update,
        }: {
          where: { planId_userId: { planId: string; userId: string } };
          create: Row;
          update: Row;
        }) =>
          asPromise(() => {
            const existing = checkIns.find({ ...where.planId_userId })[0];
            if (existing) return Object.assign(existing, update);
            return checkIns.add({ sentAt: null, ...create });
          })
      ),
      updateMany: jest.fn(),
    },
  };

  self.prisma = prisma;
  return { prisma, availability, plans, checkIns, messages, state, clock };
}

/** A confirmed-plan fixture row, starting 2026-12-05 19:30 Amsterdam (18:30Z). */
export function planRow(overrides: Row = {}): Row {
  const day = new Date('2026-12-05T00:00:00Z');
  return {
    conversationId: CONV,
    proposerId: ME,
    date: day,
    time: '19:30',
    startsAt: new Date('2026-12-05T18:30:00Z'),
    place: 'Cafe Zuid',
    note: null,
    state: 'PROPOSED',
    cancelReasonKey: null,
    cancelledBy: null,
    ...overrides,
  };
}

export function day(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}
