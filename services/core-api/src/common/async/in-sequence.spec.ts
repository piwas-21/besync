import { inSequence } from './in-sequence';

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
};
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('inSequence', () => {
  it('starts the next item only after the previous one settled', async () => {
    const gates = [deferred(), deferred()];
    const started: number[] = [];
    const done = inSequence([0, 1], (item, index) => {
      started.push(item);
      return gates[index]!.promise;
    });

    await flush();
    expect(started).toEqual([0]);

    gates[0]!.resolve();
    await flush();
    expect(started).toEqual([0, 1]);

    gates[1]!.resolve();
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
