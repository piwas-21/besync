/**
 * Shared setup of the integration suites (`*.int-spec.ts`): a real PostgreSQL, never a mock.
 *
 * The database comes ONLY from INTEGRATION_DATABASE_URL. DATABASE_URL is deliberately never read:
 * locally it points to the development database, and these suites TRUNCATE the tables they touch.
 * Without the variable the suites are skipped, unless INTEGRATION_REQUIRED=1 (set in CI), where a
 * missing variable is an error instead of a silent skip.
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { Client } from 'pg';
import { PrismaClient } from '../../prisma/generated/prisma/client';

function integrationDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const url = env.INTEGRATION_DATABASE_URL?.trim();
  if (url) return url;
  if (env.INTEGRATION_REQUIRED === '1') {
    throw new Error(
      'INTEGRATION_REQUIRED=1 but INTEGRATION_DATABASE_URL is not set: the integration suites ' +
        'must run against a real PostgreSQL here and may not be skipped'
    );
  }
  return undefined;
}

export class IntegrationDb {
  readonly prisma: PrismaClient;
  private readonly clients: Client[] = [];

  constructor(private readonly url: string) {
    this.prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  }

  /** A raw node-postgres connection of its own (for concurrency tests); closed in afterAll. */
  async client(): Promise<Client> {
    const client = new Client({ connectionString: this.url });
    await client.connect();
    this.clients.push(client);
    return client;
  }

  /** Empties the tables the suites touch (CASCADE also empties what references them). */
  async clean(): Promise<void> {
    await this.prisma
      .$executeRaw`TRUNCATE "subscriptions", "payment_webhook_events", "users" CASCADE`;
  }

  async close(): Promise<void> {
    await Promise.all(this.clients.map((c) => c.end().catch(() => undefined)));
    await this.prisma.$disconnect();
  }
}

/**
 * `describe` for a suite that needs the database: connects once, truncates the touched tables
 * before every test, and is skipped (describe.skip) when INTEGRATION_DATABASE_URL is unset.
 */
export function describeDb(name: string, define: (db: IntegrationDb) => void): void {
  const url = integrationDatabaseUrl();
  if (!url) {
    // Registers the tests as skipped; the callback never touches the connection.
    describe.skip(name, () => define(undefined as unknown as IntegrationDb));
    return;
  }
  describe(name, () => {
    const db = new IntegrationDb(url);
    beforeAll(async () => {
      await db.prisma.$connect();
    });
    beforeEach(async () => {
      await db.clean();
    });
    afterAll(async () => {
      await db.clean(); // the CI database is shared with the smoke step that follows
      await db.close();
    });
    define(db);
  });
}

/** Inserts a user with a fixed id (the lock order tests choose their ids). */
export async function insertUser(
  db: IntegrationDb,
  id: string,
  data: { subscriptionTier?: 'FREE' | 'MONTHLY'; subscriptionExpires?: Date | null } = {}
) {
  return db.prisma.user.create({
    data: { id, email: `${id}@int.test`, passwordHash: 'x', ...data },
  });
}

/** Polls `check` until it returns true; fails after `timeoutMs`. */
export async function waitFor(
  what: string,
  check: () => Promise<boolean>,
  timeoutMs = 10_000
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((done) => setTimeout(done, 25));
  }
  throw new Error(`Timed out waiting for: ${what}`);
}
