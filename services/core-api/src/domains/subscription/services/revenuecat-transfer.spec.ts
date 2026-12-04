import { fetchSnapshots, TRANSFER_FETCH_CONCURRENCY } from './revenuecat-transfer';

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe('fetchSnapshots', () => {
  it('reads each user once, a few at a time', async () => {
    let inFlight = 0;
    let peak = 0;
    const getPurchases = jest.fn(async () => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await tick();
      inFlight -= 1;
      return [];
    });
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'a'];

    const snapshots = await fetchSnapshots({ getPurchases }, ids);

    expect([...snapshots.keys()]).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(getPurchases).toHaveBeenCalledTimes(6);
    expect(peak).toBe(TRANSFER_FETCH_CONCURRENCY);
  });

  it('fails as a whole when one read fails, so the event is retried', async () => {
    const getPurchases = jest.fn().mockRejectedValue(new Error('down'));

    await expect(fetchSnapshots({ getPurchases }, ['a'])).rejects.toThrow('down');
  });
});
