/**
 * Tests for scripts/email-collisions.cjs (read-only report of users whose emails collide after
 * normalisation). The script is plain Node, so it is loaded with require().
 */

/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires */
const script = require('../../../scripts/email-collisions.cjs') as {
  COLLISION_QUERY: string;
  maskEmail: (email: unknown) => string;
  buildReport: (rows: unknown[]) => {
    groups: Array<{ key: string; users: Array<Record<string, unknown>> }>;
    groupCount: number;
    userCount: number;
  };
  findCollisions: (client: {
    query: (sql: string) => Promise<{ rows: unknown[] }>;
  }) => Promise<{ groupCount: number; userCount: number }>;
};
/* eslint-enable @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires */

import { normalizeEmail } from './dto/normalize-email';

describe('email-collisions script', () => {
  describe('maskEmail', () => {
    it.each([
      ['jane.doe@gmail.com', 'j***@g***.com'],
      ['Jane@Mail.Example.co.uk', 'J***@M***.uk'],
      ['a@b.io', 'a***@b***.io'],
    ])('masks %s', (input, expected) => {
      expect(script.maskEmail(input)).toBe(expected);
    });

    it('never leaves more than the first character of the local part and host', () => {
      const masked = script.maskEmail('very.secret.person@privatedomain.com');
      expect(masked).not.toMatch(/secret|person|privatedomain/);
    });

    it.each(['', 'no-at-sign', '@nolocal.com', 'nodomain@', null, undefined])(
      'fully hides the unexpected value %p',
      (input) => {
        expect(script.maskEmail(input)).toBe('***');
      }
    );
  });

  describe('buildReport', () => {
    const row = (id: string, email: string, key: string) => ({
      id,
      email,
      key,
      created_at: new Date('2026-01-02T03:04:05.000Z'),
      account_status: 'ACTIVE',
      has_password: true,
    });

    it('groups rows by normalised key and reports user ids with masked emails only', () => {
      const report = script.buildReport([
        row('u1', 'Foo@X.com', 'foo@x.com'),
        row('u2', 'foo@x.com ', 'foo@x.com'),
        row('u3', 'Bar@Y.org', 'bar@y.org'),
        row('u4', 'bar@y.org', 'bar@y.org'),
      ]);

      expect(report.groupCount).toBe(2);
      expect(report.userCount).toBe(4);
      expect(report.groups[0]?.users.map((user) => user.id)).toEqual(['u1', 'u2']);
      expect(report.groups[1]?.users.map((user) => user.id)).toEqual(['u3', 'u4']);
      expect(report.groups[0]?.users[0]).toEqual({
        id: 'u1',
        email: 'F***@X***.com',
        createdAt: '2026-01-02T03:04:05.000Z',
        accountStatus: 'ACTIVE',
        hasPassword: true,
      });
      const printed = JSON.stringify(report);
      expect(printed).not.toMatch(/foo@x\.com|bar@y\.org/i);
    });

    it('reports an empty database as zero groups', () => {
      expect(script.buildReport([])).toEqual({ groups: [], groupCount: 0, userCount: 0 });
    });
  });

  describe('findCollisions', () => {
    it('runs one SELECT inside a READ ONLY transaction and always rolls back', async () => {
      const statements: string[] = [];
      const client = {
        query: jest.fn((sql: string) => {
          statements.push(sql.trim().split(/\s+/)[0] as string);
          return Promise.resolve({ rows: [] });
        }),
      };

      await script.findCollisions(client);

      expect(client.query.mock.calls[0]?.[0]).toBe('BEGIN READ ONLY');
      expect(client.query.mock.calls[1]?.[0]).toBe("SET LOCAL statement_timeout = '30s'");
      expect(statements).toEqual(['BEGIN', 'SET', 'SELECT', 'ROLLBACK']);
    });

    it('rolls back even when the query fails', async () => {
      const calls: string[] = [];
      const client = {
        query: jest.fn((sql: string) => {
          calls.push(sql.trim().split(/\s+/)[0] as string);
          return sql.includes('FROM users')
            ? Promise.reject(new Error('boom'))
            : Promise.resolve({ rows: [] });
        }),
      };

      await expect(script.findCollisions(client)).rejects.toThrow('boom');
      expect(calls[calls.length - 1]).toBe('ROLLBACK');
    });

    it('the query contains no write statement', () => {
      expect(script.COLLISION_QUERY).not.toMatch(/\b(INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE)\b/i);
    });
  });

  it('uses the same trim + lower-case rule as the API normaliser', () => {
    // The SQL key is lower(trim(email)); keep this in step with normalizeEmail().
    expect(normalizeEmail('  Foo@X.com ')).toBe('foo@x.com');
    expect(script.COLLISION_QUERY).toMatch(/lower\(regexp_replace\(email/);
  });
});
