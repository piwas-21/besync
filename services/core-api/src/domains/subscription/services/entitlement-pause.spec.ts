import { countPauses, countPausesUsed } from './entitlement-pause';
import { pauseLogKey } from './entitlement-markers';

import { asPromise } from '../../../common/async/as-promise';
/** A pause log holding the given ids; records the ids of every query. */
function logDb(ids: string[]) {
  const queries: string[][] = [];
  const db = {
    paymentWebhookEvent: {
      findMany: jest.fn(({ where }: { where: { id: { in: string[] } } }) =>
        asPromise(() => {
          queries.push(where.id.in);
          return ids.filter((id) => where.id.in.includes(id)).map((id) => ({ id }));
        })
      ),
    },
  };
  return { db: db as never, queries };
}

describe('countPausesUsed', () => {
  it('counts consecutive log ids and stops at the first gap, in one query', async () => {
    const { db, queries } = logDb([pauseLogKey('u', 1), pauseLogKey('u', 2), pauseLogKey('u', 4)]);
    await expect(countPausesUsed(db, 'u', 5)).resolves.toBe(2);
    expect(queries).toEqual([[1, 2, 3, 4, 5].map((n) => pauseLogKey('u', n))]);
  });

  it('never counts past `cap`', async () => {
    const { db, queries } = logDb([1, 2, 3].map((n) => pauseLogKey('u', n)));
    await expect(countPausesUsed(db, 'u', 2)).resolves.toBe(2);
    expect(queries[0]).toHaveLength(2);
  });

  it('is 0 for an empty log or a zero cap (no query)', async () => {
    await expect(countPausesUsed(logDb([]).db, 'u', 3)).resolves.toBe(0);
    const zero = logDb([pauseLogKey('u', 1)]);
    await expect(countPausesUsed(zero.db, 'u', 0)).resolves.toBe(0);
    expect(zero.queries).toHaveLength(0);
  });
});

describe('countPauses', () => {
  const rows = [
    { freezeCount: 1, maxFreezes: 3 },
    { freezeCount: 2, maxFreezes: 3 },
  ];

  it('uses the log when it has entries, with no legacy part', async () => {
    const { db } = logDb([pauseLogKey('u', 1)]);
    await expect(countPauses(db, 'u', rows)).resolves.toEqual({ used: 1, legacy: 0 });
  });

  it('falls back to the highest legacy per-pass counter when the log is empty', async () => {
    await expect(countPauses(logDb([]).db, 'u', rows)).resolves.toEqual({ used: 2, legacy: 2 });
  });

  it('treats a missing legacy counter as 0', async () => {
    await expect(
      countPauses(logDb([]).db, 'u', [{ freezeCount: null, maxFreezes: 3 }])
    ).resolves.toEqual({ used: 0, legacy: 0 });
  });
});
