/**
 * In-memory stand-in for the PrismaService parts the subscription domain uses.
 * Test helper only (not a spec): supports the where/orderBy shapes used by
 * EntitlementService, SubscriptionService and the webhook service, unique constraints
 * (P2002) and transaction rollback.
 */

import { byCodeUnit } from '../../../common/ordering/code-unit-order';
import { updateRowsRaw, updateUsersRaw } from './fake-prisma-raw';

type Row = Record<string, any>;

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, cond]) => {
    const value = row[key];
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      if ('in' in cond) return (cond.in as unknown[]).includes(value);
      if ('not' in cond) return value !== cond.not;
      if ('notIn' in cond) return !(cond.notIn as unknown[]).includes(value);
    }
    return value === cond;
  });
}

function applyData(row: Row, data: Row): Row {
  const next = { ...row };
  for (const [key, value] of Object.entries(data)) {
    if (value && typeof value === 'object' && !(value instanceof Date) && 'increment' in value) {
      next[key] = (next[key] ?? 0) + (value as { increment: number }).increment;
    } else {
      next[key] = value;
    }
  }
  return next;
}

function uniqueViolation(): Error {
  return Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
}

export class FakePrisma {
  users = new Map<string, Row>();
  subscriptions = new Map<string, Row>();
  events = new Map<string, Row>();
  private seq = 0;
  private clock = 0;

  /** Spy counters for assertions. */
  lockCalls = 0;
  /** User ids in the order they were locked (FOR UPDATE). */
  lockLog: string[] = [];
  /** Keys of the per-transaction advisory locks (grant / refund serialisation), in order. */
  advisoryLog: string[] = [];

  addUser(id: string, data: Row = {}): Row {
    const user = {
      id,
      email: `${id}@besync.app`,
      accountStatus: 'ACTIVE',
      subscriptionTier: 'FREE',
      subscriptionExpires: null,
      ...data,
    };
    this.users.set(id, user);
    return user;
  }

  addSubscription(data: Row): Row {
    const id = data.id ?? `sub-${++this.seq}`;
    const row = {
      id,
      autoRenewalEnabled: false,
      usedDays: 0,
      isFrozen: false,
      frozenAt: null,
      freezeCount: 0,
      maxFreezes: 5,
      environment: 'PRODUCTION',
      status: 'ACTIVE',
      amount: null,
      currency: 'EUR',
      // The database default (now()): strictly increasing, so creation order is purchase order.
      createdAt: this.nextCreatedAt(),
      ...data,
    };
    // An explicit createdAt (createMany) moves the clock on, so later defaults never sort before it.
    this.clock = Math.max(this.clock, row.createdAt.getTime());
    this.subscriptions.set(id, row);
    return row;
  }

  /** Wall-clock time that never repeats, like consecutive now() defaults without a tie. */
  private nextCreatedAt(): Date {
    this.clock = Math.max(Date.now(), this.clock + 1);
    return new Date(this.clock);
  }

  rows(userId?: string): Row[] {
    return [...this.subscriptions.values()].filter((r) => !userId || r.userId === userId);
  }

  private snapshot() {
    const clone = (m: Map<string, Row>) =>
      new Map([...m].map(([k, v]) => [k, { ...v }] as [string, Row]));
    return {
      users: clone(this.users),
      subscriptions: clone(this.subscriptions),
      events: clone(this.events),
    };
  }

  user = {
    findUnique: async ({ where }: { where: Row }) => {
      const row = this.users.get(where.id);
      return row ? { ...row } : null;
    },
    update: async ({ where, data }: { where: Row; data: Row }) => {
      const row = this.users.get(where.id);
      if (!row) throw new Error('user not found');
      const next = applyData(row, data);
      this.users.set(where.id, next);
      return { ...next };
    },
  };

  subscription = {
    findUnique: async ({ where }: { where: Row }) => {
      const row = this.rows().find((r) => matches(r, where));
      return row ? { ...row } : null;
    },
    findFirst: async ({ where, orderBy }: { where?: Row; orderBy?: Row | Row[] } = {}) => {
      const found = this.sorted(
        this.rows().filter((r) => matches(r, where)),
        orderBy
      );
      return found[0] ? { ...found[0] } : null;
    },
    findMany: async ({ where, orderBy }: { where?: Row; orderBy?: Row | Row[] } = {}) =>
      this.sorted(
        this.rows().filter((r) => matches(r, where)),
        orderBy
      ).map((r) => ({ ...r })),
    create: async ({ data }: { data: Row }) => {
      if (this.rows().some((r) => r.storeTransactionId === data.storeTransactionId)) {
        throw uniqueViolation();
      }
      return { ...this.addSubscription(data) };
    },
    /** One statement, like Prisma's createMany: a duplicate transaction id or id fails it all. */
    createMany: async ({ data }: { data: Row[] }) => {
      const transactions = data.map((d) => d.storeTransactionId);
      const ids = data.flatMap((d) => (d.id ? [d.id] : []));
      if (
        new Set(transactions).size !== transactions.length ||
        new Set(ids).size !== ids.length ||
        this.rows().some((r) => transactions.includes(r.storeTransactionId) || ids.includes(r.id))
      ) {
        throw uniqueViolation();
      }
      for (const d of data) this.addSubscription(d);
      return { count: data.length };
    },
    update: async ({ where, data }: { where: Row; data: Row }) => {
      const row = this.subscriptions.get(where.id);
      if (!row) throw new Error('subscription not found');
      const next = applyData(row, data);
      this.subscriptions.set(where.id, next);
      return { ...next };
    },
    updateMany: async ({ where, data }: { where?: Row; data: Row }) => {
      const hit = this.rows().filter((r) => matches(r, where));
      for (const row of hit) this.subscriptions.set(row.id, applyData(row, data));
      return { count: hit.length };
    },
  };

  paymentWebhookEvent = {
    findUnique: async ({ where }: { where: Row }) => {
      const row = this.events.get(where.id);
      return row ? { ...row } : null;
    },
    findMany: async ({ where }: { where?: Row } = {}) =>
      [...this.events.values()].filter((e) => matches(e, where)).map((e) => ({ ...e })),
    create: async ({ data }: { data: Row }) => {
      if (this.events.has(data.id)) throw uniqueViolation();
      this.events.set(data.id, { ...data, createdAt: new Date() });
      return data;
    },
    /** One statement, like Prisma's createMany without skipDuplicates: any duplicate id fails it all. */
    createMany: async ({ data }: { data: Row[] }) => {
      const ids = data.map((d) => d.id);
      if (new Set(ids).size !== ids.length || ids.some((id) => this.events.has(id))) {
        throw uniqueViolation();
      }
      for (const d of data) this.events.set(d.id, { ...d, createdAt: new Date() });
      return { count: data.length };
    },
  };

  /**
   * Recognises the raw statements by the SQL token each is built around (`pg_advisory_xact_lock`,
   * `FOR UPDATE`); their first bound value is the uuid / text array (or, for one advisory lock, the key).
   * Like PostgreSQL, except that the advisory statement takes its keys distinct and in byte order
   * (the real one orders by hashtext first; that order is proven in test/integration), the row-lock
   * statement locks the rows that exist in ascending id order, and an unknown statement fails.
   */
  $queryRaw = async (...args: unknown[]) => {
    const sql = ((args[0] as readonly string[]) ?? []).join('?');
    // The single advisory lock binds one key; the batch statements bind an array.
    const values: unknown[] = Array.isArray(args[1]) ? args[1] : [args[1]];
    if (sql.includes('pg_advisory_xact_lock')) {
      this.advisoryLog.push(...[...new Set(values.map(String))].sort(byCodeUnit));
      return [];
    }
    if (sql.includes('FOR UPDATE')) {
      this.lockCalls += 1;
      this.lockLog.push(
        ...[...new Set(values.map(String))].filter((id) => this.users.has(id)).sort(byCodeUnit)
      );
      return [];
    }
    throw new Error(`FakePrisma: unexpected $queryRaw: ${sql}`);
  };

  /**
   * The relay statement (`UPDATE subscriptions`). Bound values in template order: is_frozen,
   * frozen_at, status, updated_at, then the unnest arrays ids, starts, ends, remaining days.
   * Returns the number of rows updated, like PostgreSQL; ids that do not exist are not matched.
   */
  $executeRaw = async (...args: unknown[]): Promise<number> => {
    const sql = ((args[0] as readonly string[]) ?? []).join('?');
    if (sql.includes('UPDATE users')) return updateUsersRaw(this.users, args);
    if (sql.includes('v.user_id')) return updateRowsRaw(this.subscriptions, args);
    if (!sql.includes('UPDATE subscriptions')) {
      throw new Error(`FakePrisma: unexpected $executeRaw: ${sql}`);
    }
    const [, isFrozen, frozenAt, status, updatedAt, ids, starts, ends, remaining] = args as [
      unknown,
      boolean,
      string | null,
      string,
      string,
      string[],
      string[],
      string[],
      number[],
    ];
    let count = 0;
    ids.forEach((id, i) => {
      const row = this.subscriptions.get(id);
      if (!row) return;
      count += 1;
      this.subscriptions.set(id, {
        ...row,
        startDate: new Date(starts[i]!),
        endDate: new Date(ends[i]!),
        remainingDays: remaining[i],
        isFrozen,
        frozenAt: frozenAt === null ? null : new Date(frozenAt),
        status,
        updatedAt: new Date(updatedAt),
      });
    });
    return count;
  };

  $transaction = async <T>(fn: (tx: FakePrisma) => Promise<T>): Promise<T> => {
    const before = this.snapshot();
    try {
      // Each transaction gets its own handle (the real client does too): the entitlement service
      // keys its per-transaction lock bookkeeping on it.
      return await fn(Object.create(this) as FakePrisma);
    } catch (error) {
      this.users = before.users;
      this.subscriptions = before.subscriptions;
      this.events = before.events;
      throw error;
    }
  };

  private sorted(rows: Row[], orderBy?: Row | Row[]): Row[] {
    if (!orderBy) return rows;
    const keys = (Array.isArray(orderBy) ? orderBy : [orderBy]).map(
      (o) => Object.entries(o)[0] as [string, 'asc' | 'desc']
    );
    const val = (v: unknown) => (v instanceof Date ? v.getTime() : (v as any));
    return [...rows].sort((a, b) => {
      for (const [key, dir] of keys) {
        const av = val(a[key]);
        const bv = val(b[key]);
        if (av === bv) continue;
        const cmp = av < bv ? -1 : 1;
        return dir === 'desc' ? -cmp : cmp;
      }
      return 0;
    });
  }
}
