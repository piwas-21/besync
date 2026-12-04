import { removePhotoRow } from './photo-transactions';

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('removePhotoRow', () => {
  it('runs one query at a time on the transaction connection', async () => {
    const releases: Array<() => void> = [];
    const orders: Array<{ id: string; order: number }> = [];
    let inFlight = 0;
    let peak = 0;
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      photo: {
        delete: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([
          { id: 'a', isPrimary: true },
          { id: 'b', isPrimary: false },
          { id: 'c', isPrimary: false },
        ]),
        update: jest.fn(({ where, data }) => {
          orders.push({ id: where.id, order: data.order });
          inFlight += 1;
          peak = Math.max(peak, inFlight);
          return new Promise<void>((resolve) => {
            releases.push(() => {
              inFlight -= 1;
              resolve();
            });
          });
        }),
      },
    };
    const prisma = { $transaction: (run: (client: typeof tx) => unknown) => run(tx) };

    const done = removePhotoRow(prisma as never, 'profile', 'gone');
    for (let i = 0; i < 3; i++) {
      await flush();
      releases[i]?.();
    }
    await done;

    expect(peak).toBe(1);
    expect(orders).toEqual([
      { id: 'a', order: 0 },
      { id: 'b', order: 1 },
      { id: 'c', order: 2 },
    ]);
  });
});
