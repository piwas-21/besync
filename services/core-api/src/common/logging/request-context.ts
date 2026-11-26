import { AsyncLocalStorage } from 'node:async_hooks';

interface RequestContext {
  readonly reqId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** Runs `next` with the request id available to every log call made inside it. */
export function runWithRequestId<T>(reqId: string, next: () => T): T {
  return storage.run({ reqId }, next);
}

export function currentRequestId(): string | undefined {
  return storage.getStore()?.reqId;
}
