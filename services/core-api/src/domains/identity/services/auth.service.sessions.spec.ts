/**
 * Auth Service - sessions: refresh rotation, reuse detection, logout, logout-all,
 * password reset revocation, tokenVersion checks.
 */

import * as crypto from 'crypto';
import { UnauthorizedException } from '@nestjs/common';
import { createAuthHarness, mockUser, AuthHarness } from './auth.service.test-harness';

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');
const FAMILY = '11111111-1111-4111-8111-111111111111';
const RAW = 'raw-refresh-token-value-0123456789';

const storedToken = (overrides: Record<string, unknown> = {}) => ({
  id: 'rt-1',
  userId: mockUser.id,
  tokenHash: sha256(RAW),
  familyId: FAMILY,
  expiresAt: new Date(Date.now() + 60_000),
  familyExpiresAt: new Date(Date.now() + 80 * 24 * 3600 * 1000),
  revokedAt: null,
  replacedById: null,
  ...overrides,
});

describe('AuthService sessions', () => {
  let h: AuthHarness;

  beforeEach(() => {
    h = createAuthHarness();
  });

  describe('configuration', () => {
    it('defaults to a 15 minute access token and a 30 day refresh token', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue(mockUser);

      const result = await h.service.register({ email: 'a@b.co', password: 'SecureP@ss123' });

      expect(result.expiresIn).toBe(15 * 60);
      const stored = h.prisma.refreshToken.create.mock.calls[0]![0].data;
      const lifetime = stored.expiresAt.getTime() - Date.now();
      expect(lifetime).toBeGreaterThan(29.9 * 24 * 3600 * 1000);
      expect(lifetime).toBeLessThanOrEqual(30 * 24 * 3600 * 1000);
    });

    it('honours JWT_ACCESS_TTL and JWT_REFRESH_TTL', async () => {
      const custom = createAuthHarness({ JWT_ACCESS_TTL: '5m', JWT_REFRESH_TTL: '7d' });
      custom.prisma.user.findUnique.mockResolvedValue(null);
      custom.prisma.user.create.mockResolvedValue(mockUser);

      const result = await custom.service.register({ email: 'a@b.co', password: 'SecureP@ss123' });

      expect(result.expiresIn).toBe(300);
      const stored = custom.prisma.refreshToken.create.mock.calls[0]![0].data;
      expect(stored.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(7 * 24 * 3600 * 1000);
    });

    it('fails at boot on an invalid TTL', () => {
      expect(() => createAuthHarness({ JWT_ACCESS_TTL: 'soon' })).toThrow(/Invalid duration/);
    });
  });

  describe('refresh token storage', () => {
    it('stores only the SHA-256 of a 32-byte random token, never the raw value', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue(mockUser);

      const result = await h.service.register({ email: 'a@b.co', password: 'SecureP@ss123' });

      const data = h.prisma.refreshToken.create.mock.calls[0]![0].data;
      expect(data.tokenHash).toBe(sha256(result.refreshToken));
      expect(JSON.stringify(data)).not.toContain(result.refreshToken);
      expect(Buffer.from(result.refreshToken, 'base64url')).toHaveLength(32);
      expect(data.userId).toBe(mockUser.id);
      expect(data.familyId).toEqual(expect.any(String));
    });

    it('binds the access token to the refresh-token family through sid', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue(mockUser);

      await h.service.register({ email: 'a@b.co', password: 'SecureP@ss123' });

      const family = h.prisma.refreshToken.create.mock.calls[0]![0].data.familyId;
      expect(h.jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ sid: family }));
    });
  });

  describe('refreshSession', () => {
    beforeEach(() => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken());
      h.prisma.user.findUnique.mockResolvedValue({ ...mockUser, tokenVersion: 3 });
      // the user row as seen under the lock inside the rotation transaction
      h.prisma.$queryRaw.mockResolvedValue([{ token_version: 3, account_status: 'ACTIVE' }]);
    });

    it('rotates: revokes the presented token and issues a new pair in the same family', async () => {
      const result = await h.service.refreshSession(RAW);

      expect(h.prisma.refreshToken.findUnique).toHaveBeenCalledWith({ where: { tokenHash: sha256(RAW) } });
      const claim = h.prisma.refreshToken.updateMany.mock.calls[0]![0];
      expect(claim.where).toEqual({ id: 'rt-1', revokedAt: null });
      expect(claim.data.revokedAt).toBeInstanceOf(Date);

      const created = h.prisma.refreshToken.create.mock.calls[0]![0].data;
      expect(created.familyId).toBe(FAMILY);
      expect(created.id).toBe(claim.data.replacedById);
      expect(result.refreshToken).not.toBe(RAW);
      expect(created.tokenHash).toBe(sha256(result.refreshToken));
      expect(result.token).toBe('mock-jwt-token');
      expect(h.jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ sub: mockUser.id, tv: 3, sid: FAMILY }));
    });

    it('rejects an unknown token', async () => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(null);

      await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);
      expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('rejects an expired token without revoking the family', async () => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken({ expiresAt: new Date(Date.now() - 1000) }));

      await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);
      expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('revokes the whole family when an already-revoked token is presented (reuse)', async () => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken({ revokedAt: new Date() }));

      await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);

      expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { familyId: FAMILY, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('treats a lost race (another request already revoked it) as reuse and revokes the family', async () => {
      h.prisma.refreshToken.updateMany
        .mockResolvedValueOnce({ count: 0 }) // atomic claim lost
        .mockResolvedValueOnce({ count: 2 }); // family revoke

      await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);

      expect(h.prisma.refreshToken.updateMany).toHaveBeenLastCalledWith({
        where: { familyId: FAMILY, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it.each(['SUSPENDED', 'BANNED', 'DELETED'] as const)(
      'refuses and ends the family for a %s account',
      async (accountStatus) => {
        h.prisma.user.findUnique.mockResolvedValue({ ...mockUser, accountStatus });

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);

        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
        expect(h.prisma.refreshToken.updateMany).toHaveBeenLastCalledWith({
          where: { familyId: FAMILY, revokedAt: null },
          data: { revokedAt: expect.any(Date) },
        });
      },
    );

    it('rejects when the user no longer exists', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);

      await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);
    });

    describe('reuse detection and the lost-response retry (one live chain)', () => {
      type Row = {
        id: string;
        userId: string;
        tokenHash: string;
        familyId: string;
        familyExpiresAt: Date;
        expiresAt: Date;
        revokedAt: Date | null;
        replacedById: string | null;
      };

      let rows: Row[];
      const raw = (name: string) => `raw-${name}-0123456789abcdef`;
      const row = (name: string, overrides: Partial<Row> = {}): Row => ({
        id: name,
        userId: mockUser.id,
        tokenHash: sha256(raw(name)),
        familyId: FAMILY,
        familyExpiresAt: new Date(Date.now() + 80 * 24 * 3600 * 1000),
        expiresAt: new Date(Date.now() + 20 * 24 * 3600 * 1000),
        revokedAt: null,
        replacedById: null,
        ...overrides,
      });
      const ago = (ms: number) => new Date(Date.now() - ms);
      const byName = (name: string) => rows.find((r) => r.id === name)!;
      const live = () => rows.filter((r) => !r.revokedAt);

      /** A tiny in-memory refresh_tokens table behind the prisma mock. */
      const installTable = (initial: Row[]) => {
        rows = initial;
        const matches = (r: Row, where: Record<string, unknown>) =>
          Object.entries(where).every(([key, value]) => (r as Record<string, unknown>)[key] === value);
        h.prisma.refreshToken.findUnique.mockImplementation(
          async ({ where }: { where: Record<string, unknown> }) => rows.find((r) => matches(r, where)) ?? null,
        );
        h.prisma.refreshToken.updateMany.mockImplementation(
          async ({ where, data }: { where: Record<string, unknown>; data: Partial<Row> }) => {
            const hit = rows.filter((r) => matches(r, where));
            hit.forEach((r) => Object.assign(r, data));
            return { count: hit.length };
          },
        );
        h.prisma.refreshToken.create.mockImplementation(async ({ data }: { data: Partial<Row> }) => {
          rows.push({ revokedAt: null, replacedById: null, ...data } as Row);
          return data;
        });
      };

      it('normal rotation leaves exactly one live token', async () => {
        installTable([row('T0')]);

        await h.service.refreshSession(raw('T0'));

        expect(live()).toHaveLength(1);
        expect(byName('T0').replacedById).toBe(live()[0]!.id);
      });

      it('LOST RESPONSE: the retry with the same token keeps the user logged in and leaves exactly one live token', async () => {
        installTable([row('T0')]);
        await h.service.refreshSession(raw('T0')); // server rotated, the client never stored the answer
        const successorId = byName('T0').replacedById!;

        const retried = await h.service.refreshSession(raw('T0')); // ...and retries with T0

        expect(retried.refreshToken).toEqual(expect.any(String));
        expect(retried.token).toBe('mock-jwt-token');
        expect(h.jwt.sign).toHaveBeenLastCalledWith(expect.objectContaining({ sid: FAMILY }));
        // only ONE chain is alive: the unused successor was killed, the fresh token is the only live one
        expect(live()).toHaveLength(1);
        expect(live()[0]!.tokenHash).toBe(sha256(retried.refreshToken));
        expect(byName(successorId).revokedAt).toBeInstanceOf(Date);
        expect(byName(successorId).replacedById).toBeNull(); // killed, not rotated
        expect(live()[0]!.familyId).toBe(FAMILY);
      });

      it('the refreshed pair keeps working: the next normal refresh with the retry result succeeds', async () => {
        installTable([row('T0')]);
        await h.service.refreshSession(raw('T0'));
        const retried = await h.service.refreshSession(raw('T0'));

        const next = await h.service.refreshSession(retried.refreshToken);

        expect(next.refreshToken).toEqual(expect.any(String));
        expect(live()).toHaveLength(1);
      });

      it('THIEF RETRIES FIRST: the real user then refreshes with the successor -> family revoked', async () => {
        // T0 was rotated to S; the real user got S, a thief holds T0
        installTable([row('T0', { revokedAt: ago(10_000), replacedById: 'S' }), row('S')]);

        await h.service.refreshSession(raw('T0')); // thief: passes as a lost-response retry, kills S
        expect(live()).toHaveLength(1);

        await expect(h.service.refreshSession(raw('S'))).rejects.toThrow(UnauthorizedException); // real user

        expect(live()).toHaveLength(0); // the whole family, thief's token included
      });

      it('LOST RESPONSE TWICE: T0 -> T1 (lost) -> retry T0 -> T2 (lost) -> retry T0 -> T3 keeps the user in with one live token', async () => {
        installTable([row('T0')]);
        await h.service.refreshSession(raw('T0')); // T1, answer lost
        const t2 = await h.service.refreshSession(raw('T0')); // retry, answer lost again
        const t3 = await h.service.refreshSession(raw('T0')); // retry again

        expect(t3.refreshToken).toEqual(expect.any(String));
        expect(live()).toHaveLength(1);
        expect(live()[0]!.tokenHash).toBe(sha256(t3.refreshToken));
        expect(live()[0]!.tokenHash).not.toBe(sha256(t2.refreshToken)); // T2 was killed
        // the presented token points at the newest successor
        expect(byName('T0').replacedById).toBe(live()[0]!.id);
        // and the user can carry on normally with T3
        await expect(h.service.refreshSession(t3.refreshToken)).resolves.toBeDefined();
        expect(live()).toHaveLength(1);
      });

      it('the window stays anchored to the ORIGINAL rotation: retries never extend it', async () => {
        installTable([row('T0', { revokedAt: ago(23 * 3600_000), replacedById: 'S' }), row('S')]);
        const rotatedAt = byName('T0').revokedAt;

        await h.service.refreshSession(raw('T0')); // inside the 24 h window: allowed

        expect(byName('T0').revokedAt).toBe(rotatedAt); // unchanged by the retry
        byName('T0').revokedAt = ago(25 * 3600_000); // time passes: now past 24 h after the rotation
        await expect(h.service.refreshSession(raw('T0'))).rejects.toThrow(UnauthorizedException);
        expect(live()).toHaveLength(0);
      });

      it('THIEF FIRST after a lost retry: T0 -> T1, user retries -> T2 (lost), thief retries T0 -> T3, user presents T2 -> family revoked', async () => {
        installTable([row('T0')]);
        await h.service.refreshSession(raw('T0')); // T1 (lost)
        const t2 = await h.service.refreshSession(raw('T0')); // user's retry -> T2 (lost)
        const t3 = await h.service.refreshSession(raw('T0')); // thief replays T0 -> T3, kills T2
        expect(live()).toHaveLength(1);

        await expect(h.service.refreshSession(t2.refreshToken)).rejects.toThrow(UnauthorizedException);

        expect(live()).toHaveLength(0); // including the thief's T3
        expect(t3.refreshToken).toEqual(expect.any(String));
      });

      it('once the successor has been USED, the old token is no longer retryable -> family revoked', async () => {
        installTable([row('T0')]);
        await h.service.refreshSession(raw('T0')); // T1
        const t2 = await h.service.refreshSession(raw('T0')); // retry -> T2
        await h.service.refreshSession(t2.refreshToken); // the user uses T2 normally -> T3

        await expect(h.service.refreshSession(raw('T0'))).rejects.toThrow(UnauthorizedException);

        expect(live()).toHaveLength(0);
      });

      it('RECOVERS after 5 minutes (a suspended or killed app that never saw the answer)', async () => {
        installTable([row('T0', { revokedAt: ago(5 * 60_000), replacedById: 'S' }), row('S')]);

        const result = await h.service.refreshSession(raw('T0'));

        expect(result.refreshToken).toEqual(expect.any(String));
        expect(live()).toHaveLength(1);
      });

      it('RECOVERS after 23 hours but not after 24 hours (default window)', async () => {
        installTable([row('T0', { revokedAt: ago(23 * 3600_000), replacedById: 'S' }), row('S')]);
        await expect(h.service.refreshSession(raw('T0'))).resolves.toBeDefined();

        installTable([row('T0', { revokedAt: ago(24 * 3600_000 + 1_000), replacedById: 'S' }), row('S')]);
        await expect(h.service.refreshSession(raw('T0'))).rejects.toThrow(UnauthorizedException);
        expect(live()).toHaveLength(0);
      });

      it('the window is configurable: JWT_LOST_RESPONSE_WINDOW=10m', async () => {
        const short = createAuthHarness({ JWT_LOST_RESPONSE_WINDOW: '10m' });
        // (a separate harness: re-point the helpers at it)
        h = short;
        h.prisma.user.findUnique.mockResolvedValue({ ...mockUser, tokenVersion: 3 });
        h.prisma.$queryRaw.mockResolvedValue([{ token_version: 3, account_status: 'ACTIVE' }]);
        installTable([row('T0', { revokedAt: ago(9 * 60_000), replacedById: 'S' }), row('S')]);
        await expect(h.service.refreshSession(raw('T0'))).resolves.toBeDefined();

        installTable([row('T0', { revokedAt: ago(11 * 60_000), replacedById: 'S' }), row('S')]);
        await expect(h.service.refreshSession(raw('T0'))).rejects.toThrow(UnauthorizedException);
      });

      describe('reuse revocation is serialised with rotation / retry (user-row lock)', () => {
        /** user row state + a FOR UPDATE mutex that holds from lock until the transaction ends */
        const installLockedDatabase = (tokenVersion: number) => {
          const state = { tokenVersion };
          let tail: Promise<unknown> = Promise.resolve();
          h.prisma.$queryRaw.mockImplementation(async () => [
            { token_version: state.tokenVersion, account_status: 'ACTIVE' },
          ]);
          h.prisma.user.update.mockImplementation(async ({ data }: any) => {
            if (data.tokenVersion?.increment) state.tokenVersion += data.tokenVersion.increment;
            return mockUser;
          });
          h.prisma.$transaction.mockImplementation((arg: unknown) => {
            if (Array.isArray(arg)) return Promise.all(arg);
            // serialise whole transactions: the row lock is taken first thing in each of them
            const run = tail.then(() => (arg as (tx: unknown) => Promise<unknown>)(h.prisma));
            tail = run.catch(() => undefined);
            return run;
          });
          return state;
        };

        const setup = () => {
          installTable([
            row('T0', { revokedAt: ago(10_000), replacedById: 'S' }), // user's token, lost answer
            row('S'), // its unused successor
            row('K', { revokedAt: ago(5_000), replacedById: null }), // a killed token of the family
          ]);
          return installLockedDatabase(3);
        };
        const later = () => new Promise((resolve) => setTimeout(resolve, 0)); // let the other start first
        const reuse = (delay = false) =>
          (delay ? later() : Promise.resolve()).then(() =>
            h.service.refreshSession(raw('K')).catch(() => 'rejected'),
          );
        const retry = (delay = false) =>
          (delay ? later() : Promise.resolve()).then(() =>
            h.service.refreshSession(raw('T0')).catch(() => 'rejected'),
          );

        it('retry first, reuse second: the retry token is revoked too -> zero live tokens, tokenVersion bumped', async () => {
          const state = setup();

          await Promise.all([retry(), reuse(true)]); // the retry holds the lock first

          expect(live()).toHaveLength(0);
          expect(state.tokenVersion).toBe(4);
        });

        it('reuse first, retry second: the retry sees the bumped tokenVersion and is refused -> zero live tokens', async () => {
          const state = setup();

          await Promise.all([reuse(), retry(true)]); // the reuse detection holds the lock first

          expect(live()).toHaveLength(0);
          expect(state.tokenVersion).toBeGreaterThanOrEqual(4);
        });

        it('takes the user-row lock BEFORE revoking, and revokes + bumps in one transaction', async () => {
          installTable([row('K', { revokedAt: ago(5_000), replacedById: null }), row('Live')]);

          await expect(h.service.refreshSession(raw('K'))).rejects.toThrow(UnauthorizedException);

          expect(typeof h.prisma.$transaction.mock.calls[0]![0]).toBe('function');
          expect(String(h.prisma.$queryRaw.mock.calls[0]![0].join(''))).toMatch(/FOR UPDATE/);
          const lockOrder = h.prisma.$queryRaw.mock.invocationCallOrder[0]!;
          expect(lockOrder).toBeLessThan(h.prisma.refreshToken.updateMany.mock.invocationCallOrder[0]!);
          expect(h.prisma.user.update).toHaveBeenCalledWith({
            where: { id: mockUser.id },
            data: { tokenVersion: { increment: 1 } },
          });
          expect(live()).toHaveLength(0);
        });

        it('closes the sockets of the compromised session', async () => {
          installTable([row('K', { revokedAt: ago(5_000), replacedById: null })]);

          await expect(h.service.refreshSession(raw('K'))).rejects.toThrow(UnauthorizedException);

          expect(h.sessionEvents.emitSessionRevoked).toHaveBeenCalledWith({
            userId: mockUser.id,
            sessionId: FAMILY,
          });
        });

        it('does not try to bump a user that no longer exists', async () => {
          installTable([row('K', { revokedAt: ago(5_000), replacedById: null })]);
          h.prisma.$queryRaw.mockResolvedValue([]);

          await expect(h.service.refreshSession(raw('K'))).rejects.toThrow(UnauthorizedException);

          expect(h.prisma.user.update).not.toHaveBeenCalled();
          expect(live()).toHaveLength(0);
        });
      });

      it('claim lost to a concurrent rotation of the same token: re-checked under the lock, it is taken as a retry', async () => {
        // the unlocked read still saw T0 active, but by the time we hold the lock a concurrent
        // request already rotated it (T0 -> S, S unused, just now)
        installTable([row('T0'), row('S')]);
        const realFindUnique = h.prisma.refreshToken.findUnique.getMockImplementation()!;
        let firstRead = true;
        h.prisma.refreshToken.findUnique.mockImplementation(async (args: any) => {
          const found = await realFindUnique(args);
          if (firstRead && args.where.tokenHash) {
            firstRead = false;
            return { ...found }; // stale snapshot: T0 active
          }
          return found;
        });
        byName('T0').revokedAt = new Date(); // the concurrent rotation commits first
        byName('T0').replacedById = 'S';

        const result = await h.service.refreshSession(raw('T0'));

        expect(result.refreshToken).toEqual(expect.any(String));
        expect(live()).toHaveLength(1); // S killed, one fresh token
        expect(byName('S').replacedById).toBeNull();
        expect(byName('S').revokedAt).toBeInstanceOf(Date);
      });

      it('claim lost and the token does NOT qualify as a retry (successor already used): family revoked + tokenVersion bumped', async () => {
        installTable([row('T0'), row('S', { revokedAt: new Date(), replacedById: 'S2' }), row('S2')]);
        const realFindUnique = h.prisma.refreshToken.findUnique.getMockImplementation()!;
        let firstRead = true;
        h.prisma.refreshToken.findUnique.mockImplementation(async (args: any) => {
          const found = await realFindUnique(args);
          if (firstRead && args.where.tokenHash) {
            firstRead = false;
            return { ...found };
          }
          return found;
        });
        byName('T0').revokedAt = new Date();
        byName('T0').replacedById = 'S';

        await expect(h.service.refreshSession(raw('T0'))).rejects.toThrow(UnauthorizedException);

        expect(live()).toHaveLength(0);
        expect(h.prisma.user.update).toHaveBeenCalledWith({
          where: { id: mockUser.id },
          data: { tokenVersion: { increment: 1 } },
        });
      });

      it('JWT_LOST_RESPONSE_WINDOW above 7 days, or above JWT_REFRESH_TTL, fails at boot', () => {
        expect(() => createAuthHarness({ JWT_LOST_RESPONSE_WINDOW: '8d' })).toThrow(/at most 7d/);
        expect(() =>
          createAuthHarness({ JWT_REFRESH_TTL: '1d', JWT_LOST_RESPONSE_WINDOW: '2d' }),
        ).toThrow(/JWT_REFRESH_TTL/);
        // a short refresh TTL with the default window is fine (the default adapts)
        expect(() => createAuthHarness({ JWT_REFRESH_TTL: '12h' })).not.toThrow();
      });

      it('an invalid JWT_LOST_RESPONSE_WINDOW fails at boot', () => {
        expect(() => createAuthHarness({ JWT_LOST_RESPONSE_WINDOW: 'soon' })).toThrow(/Invalid duration/);
      });

      it('successor already ROTATED (token two rotations back) -> family revoked', async () => {
        // T0 -> T1 -> T2 (current); the thief replays T0
        installTable([
          row('T0', { revokedAt: ago(60_000), replacedById: 'T1' }),
          row('T1', { revokedAt: ago(30_000), replacedById: 'T2' }),
          row('T2'),
        ]);

        await expect(h.service.refreshSession(raw('T0'))).rejects.toThrow(UnauthorizedException);

        expect(live()).toHaveLength(0);
        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
      });

      it('a token revoked by logout / reuse detection (no successor) -> family revoked', async () => {
        installTable([row('T0', { revokedAt: ago(1_000), replacedById: null }), row('Other')]);

        await expect(h.service.refreshSession(raw('T0'))).rejects.toThrow(UnauthorizedException);

        expect(live()).toHaveLength(0);
        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
      });

      it('a successor revoked on purpose (logout-all) is not resurrected -> family revoked', async () => {
        installTable([
          row('T0', { revokedAt: ago(5_000), replacedById: 'S' }),
          row('S', { revokedAt: ago(1_000), replacedById: null }),
        ]);

        await expect(h.service.refreshSession(raw('T0'))).rejects.toThrow(UnauthorizedException);

        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
      });

      it('the retry runs in the user-row-locked transaction, locking before it kills', async () => {
        installTable([row('T0', { revokedAt: ago(5_000), replacedById: 'S' }), row('S')]);

        await h.service.refreshSession(raw('T0'));

        expect(typeof h.prisma.$transaction.mock.calls[0]![0]).toBe('function');
        expect(String(h.prisma.$queryRaw.mock.calls[0]![0].join(''))).toMatch(/FOR UPDATE/);
        const killOrder = h.prisma.refreshToken.updateMany.mock.invocationCallOrder[0]!;
        expect(h.prisma.$queryRaw.mock.invocationCallOrder[0]!).toBeLessThan(killOrder);
      });

      it('refuses the retry (family revoked) when tokenVersion changed under the lock', async () => {
        installTable([row('T0', { revokedAt: ago(5_000), replacedById: 'S' }), row('S')]);
        h.prisma.$queryRaw.mockResolvedValue([{ token_version: 4, account_status: 'ACTIVE' }]);

        await expect(h.service.refreshSession(raw('T0'))).rejects.toThrow(UnauthorizedException);

        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
        expect(live()).toHaveLength(0);
      });

      it('two concurrent requests with the same ACTIVE token: the loser of the claim revokes the family', async () => {
        installTable([row('T0')]);
        h.prisma.refreshToken.updateMany
          .mockResolvedValueOnce({ count: 0 }) // claim lost
          .mockImplementation(async ({ where }: any) => {
            rows.filter((r) => r.familyId === where.familyId && !r.revokedAt).forEach((r) => (r.revokedAt = new Date()));
            return { count: 1 };
          });

        await expect(h.service.refreshSession(raw('T0'))).rejects.toThrow(UnauthorizedException);

        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
        expect(live()).toHaveLength(0);
      });
    });

    describe('absolute family lifetime', () => {
      it('refuses a token whose family has reached its absolute end, however fresh the token', async () => {
        h.prisma.refreshToken.findUnique.mockResolvedValue(
          storedToken({ familyExpiresAt: new Date(Date.now() - 1_000) }),
        );

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(/expired/);
        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
      });

      it('copies familyExpiresAt on rotation and never lets a token outlive its family', async () => {
        const familyEnd = new Date(Date.now() + 2 * 24 * 3600 * 1000); // 2 days left, token TTL is 30 d
        h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken({ familyExpiresAt: familyEnd }));

        await h.service.refreshSession(RAW);

        const created = h.prisma.refreshToken.create.mock.calls[0]![0].data;
        expect(created.familyExpiresAt).toEqual(familyEnd);
        expect(created.expiresAt.getTime()).toBeLessThanOrEqual(familyEnd.getTime());
      });

      it('gives a new family 90 days from login (JWT_REFRESH_MAX_TTL)', async () => {
        h.prisma.user.findUnique.mockResolvedValue(null);
        h.prisma.user.create.mockResolvedValue(mockUser);

        await h.service.register({ email: 'a@b.co', password: 'SecureP@ss123' });

        const data = h.prisma.refreshToken.create.mock.calls[0]![0].data;
        const days = (data.familyExpiresAt.getTime() - Date.now()) / (24 * 3600 * 1000);
        expect(days).toBeGreaterThan(89.9);
        expect(days).toBeLessThanOrEqual(90);
      });
    });

    describe('race with revokeAllSessions / password reset', () => {
      it('runs in a transaction that locks the user row before claiming the token', async () => {
        await h.service.refreshSession(RAW);

        const lockOrder = h.prisma.$queryRaw.mock.invocationCallOrder[0]!;
        const claimOrder = h.prisma.refreshToken.updateMany.mock.invocationCallOrder[0]!;
        expect(typeof h.prisma.$transaction.mock.calls[0]![0]).toBe('function');
        expect(lockOrder).toBeLessThan(claimOrder);
        expect(String(h.prisma.$queryRaw.mock.calls[0]![0].join(''))).toMatch(/FOR UPDATE/);
      });

      it('refuses and revokes the family when tokenVersion changed under the lock', async () => {
        // revokeAllSessions committed between our read (tv 3) and the lock (tv 4)
        h.prisma.$queryRaw.mockResolvedValue([{ token_version: 4, account_status: 'ACTIVE' }]);

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);

        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
        expect(h.prisma.refreshToken.updateMany).not.toHaveBeenCalledWith(
          expect.objectContaining({ data: expect.objectContaining({ replacedById: expect.anything() }) }),
        );
        expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
          where: { familyId: FAMILY, revokedAt: null },
          data: { revokedAt: expect.any(Date) },
        });
      });

      it('refuses when the account was suspended under the lock', async () => {
        h.prisma.$queryRaw.mockResolvedValue([{ token_version: 3, account_status: 'SUSPENDED' }]);

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);
        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
      });

      it('refuses when the token was revoked before the claim (revokeAllSessions got there first)', async () => {
        h.prisma.refreshToken.updateMany.mockResolvedValueOnce({ count: 0 });

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);
        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
      });
    });
  });

  describe('logout', () => {
    it('revokes the session family, blacklists the access token jti for its lifetime and closes that session sockets', async () => {
      const result = await h.service.logout(mockUser.id, { jti: 'jti-1', sessionId: FAMILY });

      expect(result).toEqual({ success: true, message: 'Logged out successfully' });
      expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { familyId: FAMILY, userId: mockUser.id, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(h.blacklist.blacklistToken).toHaveBeenCalledWith('jti-1', 900);
      expect(h.sessionEvents.emitSessionRevoked).toHaveBeenCalledWith({
        userId: mockUser.id,
        sessionId: FAMILY,
      });
    });

    it('also revokes the family of a refresh token sent in the body', async () => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken({ familyId: 'other-family' }));

      await h.service.logout(mockUser.id, { refreshToken: RAW });

      expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { familyId: 'other-family', userId: mockUser.id, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('takes the user-row lock first, in one transaction with the revoke (no token survives an in-flight rotation)', async () => {
      await h.service.logout(mockUser.id, { jti: 'jti-1', sessionId: FAMILY });

      expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(typeof h.prisma.$transaction.mock.calls[0]![0]).toBe('function');
      expect(h.prisma.$queryRaw).toHaveBeenCalledTimes(1);
      expect(String(h.prisma.$queryRaw.mock.calls[0]![0].join(''))).toMatch(/FOR UPDATE/);
      expect(h.prisma.$queryRaw.mock.calls[0]![1]).toBe(mockUser.id);
      expect(h.prisma.$queryRaw.mock.invocationCallOrder[0]!).toBeLessThan(
        h.prisma.refreshToken.updateMany.mock.invocationCallOrder[0]!,
      );
    });

    it('does not block or fail the logout when no refresh token / session id is known', async () => {
      await h.service.logout(mockUser.id, { jti: 'jti-1' });

      expect(h.prisma.$transaction).not.toHaveBeenCalled();
      expect(h.blacklist.blacklistToken).toHaveBeenCalledWith('jti-1', 900);
    });

    it("does not revoke somebody else's refresh token", async () => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken({ userId: 'someone-else' }));

      await h.service.logout(mockUser.id, { refreshToken: RAW });

      expect(h.prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    });

    it('succeeds without any session info and closes no sockets', async () => {
      const result = await h.service.logout(mockUser.id);

      expect(result.success).toBe(true);
      expect(h.blacklist.blacklistToken).not.toHaveBeenCalled();
      expect(h.sessionEvents.emitSessionRevoked).not.toHaveBeenCalled();
    });
  });

  describe('logoutAll / revokeAllSessions', () => {
    it('bumps tokenVersion and revokes every refresh token in one transaction, then closes all sockets', async () => {
      const result = await h.service.logoutAll(mockUser.id);

      expect(result.success).toBe(true);
      expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(h.prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { tokenVersion: { increment: 1 } },
      });
      expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: mockUser.id, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      // no sessionId = every socket of the user
      expect(h.sessionEvents.emitSessionRevoked).toHaveBeenCalledWith({ userId: mockUser.id });
    });

    it('revokeAllSessions is usable by account deletion', async () => {
      await h.service.revokeAllSessions(mockUser.id);

      expect(h.prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { tokenVersion: { increment: 1 } },
      });
    });

    it('runs extra writes (the account deletion update) inside the SAME transaction, before the revoke', async () => {
      const deletion = Promise.resolve('deleted');

      await h.service.revokeAllSessions(mockUser.id, [deletion as any]);

      expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
      const operations = h.prisma.$transaction.mock.calls[0]![0] as unknown[];
      expect(operations).toHaveLength(3);
      expect(operations[0]).toBe(deletion);
    });

    it('rolls everything back and closes no sockets when the transaction fails', async () => {
      h.prisma.$transaction.mockRejectedValue(new Error('tx failed'));

      await expect(h.service.revokeAllSessions(mockUser.id, [Promise.resolve() as any])).rejects.toThrow(
        'tx failed',
      );

      expect(h.sessionEvents.emitSessionRevoked).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    const token = 'a'.repeat(64);

    it('changes the password, bumps tokenVersion, revokes refresh tokens and consumes the reset token atomically', async () => {
      h.prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'prt-1',
        userId: mockUser.id,
        expiresAt: new Date(Date.now() + 60_000),
      });

      await h.service.resetPassword(token, 'NewSecureP@ss1');

      expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
      const updateArgs = h.prisma.user.update.mock.calls[0]![0];
      expect(updateArgs.where).toEqual({ id: mockUser.id });
      expect(updateArgs.data.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(updateArgs.data.tokenVersion).toEqual({ increment: 1 });
      expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: mockUser.id, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(h.prisma.passwordResetToken.delete).toHaveBeenCalledWith({ where: { id: 'prt-1' } });
      expect(h.sessionEvents.emitSessionRevoked).toHaveBeenCalledWith({ userId: mockUser.id });
    });

    it('clears every login lock and counter of the email (all IPs) after a successful reset', async () => {
      h.prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'prt-1',
        userId: mockUser.id,
        expiresAt: new Date(Date.now() + 60_000),
      });
      h.prisma.user.update.mockResolvedValue({ ...mockUser, email: 'Test@Example.com' });

      await h.service.resetPassword(token, 'NewSecureP@ss1');

      expect(h.backoff.clearLoginState).toHaveBeenCalledWith('test@example.com');
    });

    it('does not clear anything when the token is invalid', async () => {
      h.prisma.passwordResetToken.findUnique.mockResolvedValue(null);

      await expect(h.service.resetPassword(token, 'NewSecureP@ss1')).rejects.toThrow();

      expect(h.backoff.clearLoginState).not.toHaveBeenCalled();
    });
  });

  describe('isSessionCurrent', () => {
    it('is true for an active user whose tokenVersion matches', async () => {
      h.prisma.user.findUnique.mockResolvedValue({ tokenVersion: 2, accountStatus: 'ACTIVE' });
      await expect(h.service.isSessionCurrent('u1', 2)).resolves.toBe(true);
    });

    it('is false after the version was bumped', async () => {
      h.prisma.user.findUnique.mockResolvedValue({ tokenVersion: 3, accountStatus: 'ACTIVE' });
      await expect(h.service.isSessionCurrent('u1', 2)).resolves.toBe(false);
    });

    it('is false for a legacy token without tv, without hitting the database', async () => {
      await expect(h.service.isSessionCurrent('u1', undefined)).resolves.toBe(false);
      expect(h.prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('is false for an inactive or missing user', async () => {
      h.prisma.user.findUnique.mockResolvedValueOnce({ tokenVersion: 2, accountStatus: 'SUSPENDED' });
      await expect(h.service.isSessionCurrent('u1', 2)).resolves.toBe(false);
      h.prisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(h.service.isSessionCurrent('u1', 2)).resolves.toBe(false);
    });
  });
});
