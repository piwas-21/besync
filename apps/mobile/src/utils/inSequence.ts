/**
 * Runs `run` for each item, one after the other: the next call starts only after the previous one
 * settled. The first failure rejects the result and no later item is started.
 * For writes whose order or one-at-a-time load is intended.
 */
export function inSequence<T>(items: readonly T[], run: (item: T) => unknown): Promise<void> {
  return items.reduce<Promise<void>>(
    (previous, item) =>
      previous.then(async () => {
        await run(item);
      }),
    Promise.resolve(),
  );
}
