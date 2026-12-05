import { inSequence } from '../inSequence';

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('inSequence', () => {
  it('starts the next item only after the previous one settled', async () => {
    const release: Array<() => void> = [];
    const started: number[] = [];
    const done = inSequence([0, 1], (item) => {
      started.push(item);
      return new Promise<void>((resolve) => release.push(resolve));
    });

    await flush();
    expect(started).toEqual([0]);

    release[0]!();
    await flush();
    expect(started).toEqual([0, 1]);

    release[1]!();
    await expect(done).resolves.toBeUndefined();
  });

  it('stops at the first failure, including a synchronous throw', async () => {
    const run = jest.fn((item: number) => {
      if (item === 2) throw new Error('boom');
    });

    await expect(inSequence([1, 2, 3], run)).rejects.toThrow('boom');
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('resolves for an empty list', async () => {
    await expect(inSequence([], jest.fn())).resolves.toBeUndefined();
  });
});
