/**
 * Runs `run` now and hands back its outcome as a promise: a value or a promise it returns settles
 * the result, and a synchronous throw becomes a rejection instead of escaping to the caller.
 * For functions whose contract is "returns a promise, never throws" but that have no `await`
 * (an `async` keyword there would only be noise); the body still runs synchronously.
 */
export function asPromise<T>(run: () => T | PromiseLike<T>): Promise<T> {
  return new Promise<T>((resolve) => resolve(run()));
}
