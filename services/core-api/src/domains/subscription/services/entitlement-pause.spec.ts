import { countPauses, countPausesUsed } from './entitlement-pause';
import { pauseLogKey } from './entitlement-markers';

import { asPromise } from '../../../common/async/as-promise';
/** A pause log holding the given ids; counts the lookups made. */
function logDb(ids: string[]) {
  const lookups: string[] = [];
  const db = {
    paymentWebhookEvent: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        asPromise(() => {
          lookups.push(where.id);
          return ids.includes(where.id) ? { id: where.id } : null;
        })
      ),
    },
  };
  return { db: db as never, lookups };
}

describe('countPausesUsed', () => {
  it('counts consecutive log ids and stops at the first gap', async () => {
    const { db, lookups } = logDb([pauseLogKey('u', 1), pauseLogKey('u', 2), pauseLogKey('u', 4)]);
    await expect(countPausesUsed(db, 'u', 5)).resolves.toBe(2);
    expect(lookups).toEqual([1, 2, 3].map((n) => pauseLogKey('u', n)));
  });

  it('never looks up more than `cap` ids', async () => {
    const { db, lookups } = logDb([1, 2, 3].map((n) => pauseLogKey('u', n)));
    await expect(countPausesUsed(db, 'u', 2)).resolves.toBe(2);
    expect(lookups).toHaveLength(2);
  });

  it('is 0 for an empty log or a zero cap', async () => {
    await expect(countPausesUsed(logDb([]).db, 'u', 3)).resolves.toBe(0);
    await expect(countPausesUsed(logDb([pauseLogKey('u', 1)]).db, 'u', 0)).resolves.toBe(0);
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
