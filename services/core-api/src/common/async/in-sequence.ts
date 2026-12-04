/**
 * Runs `run` for each item, one after the other: the next call starts only after the previous one
 * settled. The first failure rejects the result and no later item is started.
 * For work whose order or one-at-a-time load is intended (lock order, writes inside a database
 * transaction, batch jobs). Independent work belongs in `mapWithConcurrency` instead.
 */
export function inSequence<T>(
  items: readonly T[],
  run: (item: T, index: number) => unknown
): Promise<void> {
  return items.reduce<Promise<void>>(
    (previous, item, index) =>
      previous.then(async () => {
        await run(item, index);
      }),
    Promise.resolve()
  );
}
