/**
 * In-memory stand-in for the PrismaService parts the subscription domain uses.
 * Test helper only (not a spec): supports the where/orderBy shapes used by
 * EntitlementService, SubscriptionService and the webhook service, unique constraints
 * (P2002) and transaction rollback.
 */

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

  /** Spy counters for assertions. */
  lockCalls = 0;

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
      createdAt: new Date(Date.now() + this.seq),
      ...data,
    };
    this.subscriptions.set(id, row);
    return row;
  }

  rows(userId?: string): Row[] {
    return [...this.subscriptions.values()].filter((r) => !userId || r.userId === userId);
  }

  private snapshot() {
    const clone = (m: Map<string, Row>) => new Map([...m].map(([k, v]) => [k, { ...v }] as [string, Row]));
    return { users: clone(this.users), subscriptions: clone(this.subscriptions), events: clone(this.events) };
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
    findFirst: async ({ where, orderBy }: { where?: Row; orderBy?: Row } = {}) => {
      const found = this.sorted(this.rows().filter((r) => matches(r, where)), orderBy);
      return found[0] ? { ...found[0] } : null;
    },
    findMany: async ({ where, orderBy }: { where?: Row; orderBy?: Row } = {}) =>
      this.sorted(this.rows().filter((r) => matches(r, where)), orderBy).map((r) => ({ ...r })),
    create: async ({ data }: { data: Row }) => {
      if (this.rows().some((r) => r.storeTransactionId === data.storeTransactionId)) {
        throw uniqueViolation();
      }
      return { ...this.addSubscription(data) };
    },
    update: async ({ where, data }: { where: Row; data: Row }) => {
      const row = this.subscriptions.get(where.id);
      if (!row) throw new Error('subscription not found');
      const next = applyData(row, data);
      this.subscriptions.set(where.id, next);
      return { ...next };
    },
  };

  paymentWebhookEvent = {
    findUnique: async ({ where }: { where: Row }) => {
      const row = this.events.get(where.id);
      return row ? { ...row } : null;
    },
    create: async ({ data }: { data: Row }) => {
      if (this.events.has(data.id)) throw uniqueViolation();
      this.events.set(data.id, { ...data, createdAt: new Date() });
      return data;
    },
  };

  $queryRaw = async (..._args: unknown[]) => {
    this.lockCalls += 1;
    return [];
  };

  $transaction = async <T>(fn: (tx: FakePrisma) => Promise<T>): Promise<T> => {
    const before = this.snapshot();
    try {
      return await fn(this);
    } catch (error) {
      this.users = before.users;
      this.subscriptions = before.subscriptions;
      this.events = before.events;
      throw error;
    }
  };

  private sorted(rows: Row[], orderBy?: Row): Row[] {
    if (!orderBy) return rows;
    const [[key, dir]] = Object.entries(orderBy) as [[string, 'asc' | 'desc']];
    return [...rows].sort((a, b) => {
      const av = a[key] instanceof Date ? a[key].getTime() : a[key];
      const bv = b[key] instanceof Date ? b[key].getTime() : b[key];
      return dir === 'desc' ? bv - av : av - bv;
    });
  }
}
