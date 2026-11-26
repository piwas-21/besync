/**
 * RecordStoreService - short-lived records with an atomic, cross-instance counter reservation
 *
 * Runs the real Lua scripts against ioredis-mock; the same cases also run against the in-process
 * fallback (Redis down) to prove both backends behave alike.
 */

import { Logger } from '@nestjs/common';
import { RecordStoreService, ReserveSpec } from './record-store.service';
import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from './testing/mock-redis';

const KEY = 'test:record:1';
const TTL = 60_000;
const SPEC: ReserveSpec = {
  counterField: 'attempts',
  max: 3,
  match: { userId: 'u1' },
  allowed: { field: 'status', values: ['pending', 'retry'] },
};
const FIELDS = { userId: 'u1', status: 'pending', attempts: '0' };

describe('RecordStoreService', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  describe.each([
    ['Redis', () => createMockRedisService()],
    ['in-process fallback (Redis down)', () => createDisconnectedRedisService()],
  ])('backed by %s', (_label, makeRedis) => {
    let store: RecordStoreService;

    beforeEach(() => {
      store = new RecordStoreService(makeRedis());
    });

    it('stores and reads a record, and it disappears after its TTL', async () => {
      await store.create(KEY, FIELDS, TTL);

      await expect(store.get(KEY)).resolves.toEqual(FIELDS);
      jest.advanceTimersByTime(TTL + 1);
      await expect(store.get(KEY)).resolves.toBeNull();
    });

    it('reads null for an unknown key and deletes a record', async () => {
      await expect(store.get('nope')).resolves.toBeNull();
      await store.create(KEY, FIELDS, TTL);

      await store.delete(KEY);

      await expect(store.get(KEY)).resolves.toBeNull();
    });

    it('create overwrites an existing record completely', async () => {
      await store.create(KEY, { ...FIELDS, extra: 'x' }, TTL);

      await store.create(KEY, FIELDS, TTL);

      await expect(store.get(KEY)).resolves.toEqual(FIELDS);
    });

    describe('reserve', () => {
      beforeEach(() => store.create(KEY, FIELDS, TTL));

      it('counts attempts up to the cap and returns the record with the new count', async () => {
        for (let attempt = 1; attempt <= 3; attempt++) {
          const result = await store.reserve(KEY, SPEC);
          expect(result).toEqual({
            outcome: 'ok',
            record: { ...FIELDS, attempts: String(attempt) },
          });
        }

        await expect(store.reserve(KEY, SPEC)).resolves.toEqual({ outcome: 'full' });
        await expect(store.get(KEY)).resolves.toMatchObject({ attempts: '3' });
      });

      it('deleteWhenFull removes the record once the cap is hit', async () => {
        const spec = { ...SPEC, max: 1, deleteWhenFull: true };
        await store.reserve(KEY, spec);

        await expect(store.reserve(KEY, spec)).resolves.toEqual({ outcome: 'full' });

        await expect(store.get(KEY)).resolves.toBeNull();
        await expect(store.reserve(KEY, spec)).resolves.toEqual({ outcome: 'missing' });
      });

      it('another owner is a mismatch and does NOT use up the owners attempts', async () => {
        const stranger = { ...SPEC, match: { userId: 'u2' } };

        await expect(store.reserve(KEY, stranger)).resolves.toEqual({ outcome: 'mismatch' });

        await expect(store.get(KEY)).resolves.toMatchObject({ attempts: '0' });
      });

      it('a state outside the allowed list is refused and counts nothing', async () => {
        await store.setField(KEY, 'status', 'failed');

        await expect(store.reserve(KEY, SPEC)).resolves.toEqual({ outcome: 'disallowed' });

        await expect(store.get(KEY)).resolves.toMatchObject({ attempts: '0', status: 'failed' });
      });

      it('an unknown or expired record is missing', async () => {
        await expect(store.reserve('nope', SPEC)).resolves.toEqual({ outcome: 'missing' });
        jest.advanceTimersByTime(TTL + 1);
        await expect(store.reserve(KEY, SPEC)).resolves.toEqual({ outcome: 'missing' });
      });

      describe('expiryField (deadline checked inside the atomic reservation)', () => {
        const withDeadline = (deadline: number) =>
          store.create(KEY, { ...FIELDS, expiresAt: String(deadline) }, TTL);
        const spec = { ...SPEC, expiryField: 'expiresAt' };

        it('reserves while the deadline has not passed', async () => {
          await withDeadline(Date.now() + 1000);

          await expect(store.reserve(KEY, spec)).resolves.toMatchObject({ outcome: 'ok' });
        });

        it('answers `expired` once the deadline has passed, even though the record still exists, and counts nothing', async () => {
          await withDeadline(Date.now() + 1000);
          jest.advanceTimersByTime(1001);

          await expect(store.reserve(KEY, spec)).resolves.toEqual({ outcome: 'expired' });

          await expect(store.get(KEY)).resolves.toMatchObject({ attempts: '0' });
        });

        it('another owner still gets `mismatch` before `expired` (no hint about the request)', async () => {
          await withDeadline(Date.now() - 1);

          await expect(store.reserve(KEY, { ...spec, match: { userId: 'u2' } })).resolves.toEqual({
            outcome: 'mismatch',
          });
        });

        it('a record without the deadline field is not expired', async () => {
          await expect(store.reserve(KEY, spec)).resolves.toMatchObject({ outcome: 'ok' });
        });
      });

      it('works without match / allowed constraints', async () => {
        await expect(
          store.reserve(KEY, { counterField: 'attempts', max: 1 })
        ).resolves.toMatchObject({
          outcome: 'ok',
        });
        await expect(store.reserve(KEY, { counterField: 'attempts', max: 1 })).resolves.toEqual({
          outcome: 'full',
        });
      });

      it('30 parallel reservations take exactly `max` attempts', async () => {
        const results = await Promise.all(
          Array.from({ length: 30 }, () => store.reserve(KEY, SPEC))
        );

        expect(results.filter((r) => r.outcome === 'ok')).toHaveLength(3);
        expect(results.filter((r) => r.outcome === 'full')).toHaveLength(27);
      });
    });

    it('setField changes one field of a live record and refuses a missing one', async () => {
      await store.create(KEY, FIELDS, TTL);

      await expect(store.setField(KEY, 'status', 'verified')).resolves.toBe(true);
      await expect(store.get(KEY)).resolves.toEqual({ ...FIELDS, status: 'verified' });
      await expect(store.setField('nope', 'status', 'x')).resolves.toBe(false);
      // and it did not create the record
      await expect(store.get('nope')).resolves.toBeNull();
    });

    it('setField never resurrects an expired record', async () => {
      await store.create(KEY, FIELDS, TTL);
      jest.advanceTimersByTime(TTL + 1);

      await expect(store.setField(KEY, 'status', 'verified')).resolves.toBe(false);
      await expect(store.get(KEY)).resolves.toBeNull();
    });

    it('adjust gives a counter back, never below zero, and never creates a record', async () => {
      await store.create(KEY, { ...FIELDS, attempts: '2' }, TTL);

      await store.adjust(KEY, 'attempts', -1);
      await expect(store.get(KEY)).resolves.toMatchObject({ attempts: '1' });
      await store.adjust(KEY, 'attempts', -5);
      await expect(store.get(KEY)).resolves.toMatchObject({ attempts: '0' });

      await store.adjust('nope', 'attempts', -1);
      await expect(store.get('nope')).resolves.toBeNull();
    });
  });

  describe.each([
    ['Redis', () => createMockRedisService()],
    ['in-process fallback (Redis down)', () => createDisconnectedRedisService()],
  ])('single-use primitives, backed by %s', (_label, makeRedis) => {
    let store: RecordStoreService;

    beforeEach(() => {
      store = new RecordStoreService(makeRedis());
    });

    it('claimOnce is true the first time and false while the claim lives', async () => {
      await expect(store.claimOnce('claim:1', TTL)).resolves.toBe(true);
      await expect(store.claimOnce('claim:1', TTL)).resolves.toBe(false);
      await expect(store.claimOnce('claim:2', TTL)).resolves.toBe(true);
    });

    it('claimOnce can be claimed again after the TTL', async () => {
      await store.claimOnce('claim:1', TTL);

      jest.advanceTimersByTime(TTL + 1);

      await expect(store.claimOnce('claim:1', TTL)).resolves.toBe(true);
    });

    it('two concurrent claims: exactly one wins', async () => {
      const results = await Promise.all([
        store.claimOnce('claim:race', TTL),
        store.claimOnce('claim:race', TTL),
      ]);

      expect(results.filter(Boolean)).toHaveLength(1);
    });

    it('consume returns the fields once and removes the record', async () => {
      await store.create(KEY, FIELDS, TTL);

      await expect(store.consume(KEY)).resolves.toEqual(FIELDS);
      await expect(store.consume(KEY)).resolves.toBeNull();
      await expect(store.get(KEY)).resolves.toBeNull();
    });

    it('consume is null for an unknown or expired record', async () => {
      await expect(store.consume('nope')).resolves.toBeNull();
      await store.create(KEY, FIELDS, TTL);

      jest.advanceTimersByTime(TTL + 1);

      await expect(store.consume(KEY)).resolves.toBeNull();
    });

    it('two concurrent consumes: exactly one gets the record', async () => {
      await store.create(KEY, FIELDS, TTL);

      const results = await Promise.all([store.consume(KEY), store.consume(KEY)]);

      expect(results.filter((r) => r !== null)).toEqual([FIELDS]);
    });
  });

  describe('single-use primitives across instances', () => {
    it('concurrent claims on two instances: exactly one wins', async () => {
      const redisA = createMockRedisService();
      const a = new RecordStoreService(redisA);
      const b = new RecordStoreService(connectSecondInstance(redisA));

      const results = await Promise.all([a.claimOnce('claim:x', TTL), b.claimOnce('claim:x', TTL)]);

      expect(results.filter(Boolean)).toHaveLength(1);
    });

    it('a record created on one instance is consumed by exactly one of two instances', async () => {
      const redisA = createMockRedisService();
      const a = new RecordStoreService(redisA);
      const b = new RecordStoreService(connectSecondInstance(redisA));
      await a.create(KEY, FIELDS, TTL);

      const results = await Promise.all([a.consume(KEY), b.consume(KEY)]);

      expect(results.filter((r) => r !== null)).toEqual([FIELDS]);
    });
  });

  it('claimOnce and consume fall back to memory when Redis fails, instead of throwing', async () => {
    const redis = createMockRedisService();
    jest.spyOn(redis, 'setIfAbsent').mockRejectedValue(new Error('READONLY'));
    jest.spyOn(redis, 'runScript').mockRejectedValue(new Error('READONLY'));
    jest.spyOn(redis, 'hsetWithTtl').mockRejectedValue(new Error('READONLY'));
    const store = new RecordStoreService(redis);
    jest.spyOn((store as any).logger, 'error').mockImplementation(() => undefined);

    await expect(store.claimOnce('claim:f', TTL)).resolves.toBe(true);
    await expect(store.claimOnce('claim:f', TTL)).resolves.toBe(false);
    await store.create(KEY, FIELDS, TTL);
    await expect(store.consume(KEY)).resolves.toEqual(FIELDS);
    await expect(store.consume(KEY)).resolves.toBeNull();
  });

  describe('across instances', () => {
    it('a record created on one instance is read, reserved and deleted from the other', async () => {
      const redisA = createMockRedisService();
      const a = new RecordStoreService(redisA);
      const b = new RecordStoreService(connectSecondInstance(redisA));

      await a.create(KEY, FIELDS, TTL);

      await expect(b.get(KEY)).resolves.toEqual(FIELDS);
      await expect(b.reserve(KEY, SPEC)).resolves.toMatchObject({ outcome: 'ok' });
      await expect(a.get(KEY)).resolves.toMatchObject({ attempts: '1' });
      await b.delete(KEY);
      await expect(a.get(KEY)).resolves.toBeNull();
    });

    it('the attempt cap is shared: parallel reservations on two instances take `max` in total', async () => {
      const redisA = createMockRedisService();
      const a = new RecordStoreService(redisA);
      const b = new RecordStoreService(connectSecondInstance(redisA));
      await a.create(KEY, FIELDS, TTL);

      const results = await Promise.all(
        Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? a : b).reserve(KEY, SPEC))
      );

      expect(results.filter((r) => r.outcome === 'ok')).toHaveLength(3);
    });
  });

  it('falls back to memory (and logs) when Redis fails, instead of throwing', async () => {
    const redis = createMockRedisService();
    jest.spyOn(redis, 'runScript').mockRejectedValue(new Error('READONLY'));
    jest.spyOn(redis, 'hsetWithTtl').mockRejectedValue(new Error('READONLY'));
    const store = new RecordStoreService(redis);
    jest
      .spyOn((store as unknown as { logger: Logger }).logger, 'error')
      .mockImplementation(() => undefined);

    await store.create(KEY, FIELDS, TTL);

    await expect(store.reserve(KEY, SPEC)).resolves.toMatchObject({ outcome: 'ok' });
  });
});
