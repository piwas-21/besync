#!/usr/bin/env node
/**
 * Read-only report: groups of users whose emails collide after normalisation (T-046).
 *
 *   DATABASE_URL=postgresql://... node scripts/email-collisions.cjs
 *
 * The API normalises emails with trim + lower-case (src/domains/identity/dto/normalize-email.ts), so
 * "Foo@X.com " and "foo@x.com" are ONE account. users.email is only case-sensitively unique, so
 * rows created before that normaliser existed can still collide: the same person can then log in
 * with only the lower-case row, and the other rows are unreachable. This script lists those groups
 * so that support can decide what to do. It never changes data (the session is READ ONLY) and
 * never prints a full email address: addresses are masked, the user ids are the handle.
 *
 * Output: one JSON document on stdout, `{ groups: [{ key, users: [{ id, email, createdAt,
 * accountStatus, hasPassword }] }], groupCount, userCount }`. Exit code 0 even when groups are
 * found (it is a report, not a gate); 1 on errors (no DATABASE_URL, no connection).
 *
 * Connection: DATABASE_URL, else DEV_DATABASE_URL (same names as src/common/prisma/database-url.ts).
 * Uses `pg`, the driver under Prisma's adapter, because the generated Prisma client is TypeScript
 * only and not loadable from a plain Node script.
 */
'use strict';

/** Same rule as normalizeEmail() in the API, with a SQL-friendly whitespace trim. */
const COLLISION_QUERY = `
  SELECT id::text AS id,
         email,
         lower(regexp_replace(email, '^\\s+|\\s+$', '', 'g')) AS key,
         created_at,
         account_status::text AS account_status,
         has_password
    FROM users
   WHERE lower(regexp_replace(email, '^\\s+|\\s+$', '', 'g')) IN (
           SELECT lower(regexp_replace(email, '^\\s+|\\s+$', '', 'g'))
             FROM users
            GROUP BY 1
           HAVING count(*) > 1
         )
   ORDER BY key, created_at, id`;

/** "jane.doe@gmail.com" -> "j***@g***.com". Anything unexpected is fully hidden. */
function maskEmail(email) {
  const value = String(email ?? '').trim();
  const at = value.lastIndexOf('@');
  if (at < 1 || at === value.length - 1) return '***';
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  const lastDot = domain.lastIndexOf('.');
  const tld = lastDot > 0 ? domain.slice(lastDot) : '';
  const host = lastDot > 0 ? domain.slice(0, lastDot) : domain;
  return `${local[0]}***@${host[0]}***${tld}`;
}

/** Rows of COLLISION_QUERY -> report groups (order preserved). */
function buildReport(rows) {
  const byKey = new Map();
  for (const row of rows) {
    const users = byKey.get(row.key) ?? [];
    users.push({
      id: row.id,
      email: maskEmail(row.email),
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
      accountStatus: row.account_status,
      hasPassword: row.has_password,
    });
    byKey.set(row.key, users);
  }
  const groups = [...byKey].map(([key, users]) => ({ key: maskEmail(key), users }));
  return {
    groups,
    groupCount: groups.length,
    userCount: groups.reduce((sum, group) => sum + group.users.length, 0),
  };
}

/**
 * The query scans and groups the whole users table with no index on the normalised key, so on a
 * large table it can run long; cap it so a support run cannot load the primary for minutes.
 */
const STATEMENT_TIMEOUT = '30s';

async function findCollisions(client) {
  await client.query('BEGIN READ ONLY');
  try {
    // SET LOCAL: scoped to this transaction, gone after ROLLBACK.
    await client.query(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT}'`);
    const { rows } = await client.query(COLLISION_QUERY);
    return buildReport(rows);
  } finally {
    await client.query('ROLLBACK');
  }
}

async function main() {
  const connectionString = process.env.DATABASE_URL || process.env.DEV_DATABASE_URL;
  if (!connectionString) {
    console.error('Set DATABASE_URL (or DEV_DATABASE_URL) to the database to inspect.');
    process.exitCode = 1;
    return;
  }
  const { Client } = require('pg');
  const client = new Client({ connectionString });
  try {
    await client.connect();
    const report = await findCollisions(client);
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(`email-collisions failed: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => undefined);
  }
}

module.exports = { COLLISION_QUERY, maskEmail, buildReport, findCollisions };

if (require.main === module) void main();
