/**
 * Seeded random ledgers for the equivalence proof: a few users (active, paused or without
 * passes), live passes laid back to back, revoked and refunded rows, "refunded before known" and
 * "granted before" markers, and a restore list with unknown products, duplicates, ties in the
 * purchase time and sometimes a target user that does not exist. Same seed, same scenario.
 */

import type { PurchaseSpec, RowSpec, Spec } from './equivalence-harness';

/** mulberry32: small deterministic PRNG. */
function prng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;
const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const quarter = (rng: Rng, lo: number, hi: number) => int(rng, lo * 4, hi * 4) / 4;
const pick = <T>(rng: Rng, items: readonly T[]): T => items[int(rng, 0, items.length - 1)]!;

/** A user's live passes, back to back: active from `start`, or all paused at `frozenDay`. */
function liveRows(rng: Rng, user: number, paused: boolean, next: () => number): RowSpec[] {
  const frozenDay = -int(rng, 1, 10);
  return Array.from({ length: int(rng, 1, 3) }).reduce<{ rows: RowSpec[]; cursor: number }>(
    ({ rows, cursor }) => {
      const id = next();
      const remDays = quarter(rng, 1, 30);
      const row: RowSpec = {
        id,
        user,
        txn: `s${id}`,
        status: paused ? 'FROZEN' : 'ACTIVE',
        startDay: paused ? frozenDay + cursor : cursor,
        remDays,
        created: id,
        ...(paused ? { frozenDay } : {}),
      };
      return { rows: [...rows, row], cursor: cursor + remDays };
    },
    { rows: [], cursor: 0 }
  ).rows;
}

function deadRows(rng: Rng, user: number, next: () => number): RowSpec[] {
  return Array.from({ length: int(rng, 0, 2) }, () => {
    const id = next();
    const status = pick(rng, ['EXPIRED', 'EXPIRED', 'REFUNDED', 'ACTIVE'] as const);
    const ranOut = status === 'ACTIVE'; // consumed pass still marked live (relay will expire it)
    return {
      id,
      user,
      txn: `s${id}`,
      status,
      startDay: ranOut ? -45 : 0,
      remDays: status === 'REFUNDED' ? 0 : ranOut ? 30 : pick(rng, [0, 0, 2.5, 12, 30]),
      created: id,
    };
  });
}

export function randomSpec(seed: number): Spec {
  const rng = prng(seed * 7919);
  let counter = 0;
  const next = () => (counter += 1);
  const userIds = [1, 2, 3, 4];
  const rows = userIds.flatMap((user) => {
    const state = pick(rng, ['active', 'paused', 'none'] as const);
    const live = state === 'none' ? [] : liveRows(rng, user, state === 'paused', next);
    return [...live, ...deadRows(rng, user, next)];
  });
  const target = rng() < 0.1 ? 5 : pick(rng, userIds);
  const ghosts = ['g1', 'g2', 'g3', 'g4'];
  const markers = ghosts.flatMap((id) =>
    rng() < 0.25
      ? [{ id: `refund:${id}`, type: 'PENDING_REFUND' }]
      : rng() < 0.2
        ? [{ id: `txn:${id}`, type: 'STORE_TRANSACTION' }]
        : []
  );
  const known = rows.length > 0 ? rows.map((r) => r.txn) : ghosts;
  const purchases = Array.from({ length: int(rng, 1, 8) }).reduce<PurchaseSpec[]>((list) => {
    const roll = rng();
    const txn =
      roll < 0.45
        ? pick(rng, known)
        : roll < 0.7
          ? pick(rng, ghosts)
          : roll < 0.85 && list.length > 0
            ? pick(rng, list).txn
            : `n${list.length}`;
    const product =
      rng() < 0.08 ? 'gold_forever' : pick(rng, ['premium_1m', 'premium_3m'] as const);
    return [...list, { txn, product, day: int(rng, -6, 3) }];
  }, []);
  return {
    users: userIds.map((id) => ({ id })),
    rows,
    markers,
    target,
    purchases,
  };
}
