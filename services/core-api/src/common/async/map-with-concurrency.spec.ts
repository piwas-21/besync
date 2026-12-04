import { mapWithConcurrency } from './map-with-concurrency';

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe('mapWithConcurrency', () => {
  it('keeps the item order and never exceeds the limit', async () => {
    let running = 0;
    let peak = 0;
    const result = await mapWithConcurrency([3, 1, 2, 1, 1], 2, async (ticks, index) => {
      running += 1;
      peak = Math.max(peak, running);
      for (let i = 0; i < ticks; i++) await tick();
      running -= 1;
      return index;
    });

    expect(result).toEqual([0, 1, 2, 3, 4]);
    expect(peak).toBe(2);
  });

  it('rejects with the first failure and starts nothing after it', async () => {
    const run = jest.fn(async (item: number) => {
      if (item === 1) throw new Error('down');
      await tick();
    });

    await expect(mapWithConcurrency([1, 2, 3, 4], 2, run)).rejects.toThrow('down');
    await tick();
    await tick();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('returns an empty list for no items', async () => {
    await expect(mapWithConcurrency([], 3, jest.fn())).resolves.toEqual([]);
  });

  it.each([0, -1, 1.5])('refuses the limit %p', async (limit) => {
    await expect(mapWithConcurrency([1], limit, jest.fn())).rejects.toThrow(RangeError);
  });
});
