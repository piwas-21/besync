/**
 * Maps `items` with at most `limit` calls in flight; results keep the order of the items.
 * A new call starts as soon as one finishes. After the first failure no further item is started
 * and the result rejects with that failure (calls already in flight are not cancelled).
 * Never use it inside a database transaction: a transaction has one connection (see `inSequence`).
 */
export function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  run: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) {
    return Promise.reject(new RangeError('limit must be a positive integer'));
  }
  const results = new Array<R>(items.length);
  let next = 0;
  let failed = false;

  const worker = async (): Promise<void> => {
    if (failed || next >= items.length) return;
    const index = next++;
    try {
      results[index] = await run(items[index] as T, index);
    } catch (error) {
      failed = true;
      throw error;
    }
    return worker();
  };

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  return Promise.all(workers).then(() => results);
}
