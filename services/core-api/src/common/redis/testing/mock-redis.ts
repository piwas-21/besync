/**
 * Test helpers: a RedisService backed by ioredis-mock instead of a server.
 *
 * ioredis-mock runs the real Lua scripts (through a Lua VM), so specs exercise the same atomic
 * scripts production runs. Instances created from the same mock share one in-memory dataset, which
 * lets a spec play "two API instances talking to one Redis".
 *
 * Test-only (dev dependency ioredis-mock); never import from production code.
 */

import RedisMock from 'ioredis-mock';
import { RedisService } from '../redis.service';

export type MockRedisClient = InstanceType<typeof RedisMock>;

let datasetCounter = 0;

/**
 * A mock client on its own dataset. ioredis-mock shares data between all clients with the same
 * host and port, so every call gets a unique host to keep specs isolated from each other.
 */
export function createMockClient(): MockRedisClient {
  datasetCounter += 1;
  return new RedisMock({ host: `mock-redis-${datasetCounter}`, port: 6379 });
}

/** A RedisService that reports "connected" and talks to the given (or a fresh) mock client. */
export function createMockRedisService(client: MockRedisClient = createMockClient()): RedisService {
  // ioredis-mock's TIME rounds the seconds and takes the microseconds from a monotonic clock, so a
  // script reading TIME would not follow jest's fake timers. Scripts are run with the TIME call
  // replaced by the exact wall clock (Date.now()); everything else in the script stays real.
  const realEval = client.eval.bind(client) as (...args: unknown[]) => Promise<unknown>;
  const evalWithExactTime = (script: string, ...rest: unknown[]) =>
    realEval(
      script.replaceAll("redis.call('TIME')", () => {
        const ms = Date.now();
        return `{'${Math.floor(ms / 1000)}','${(ms % 1000) * 1000}'}`;
      }),
      ...rest
    );
  Object.assign(client, { status: 'ready', eval: evalWithExactTime });
  const service = new RedisService({ get: jest.fn() } as never);
  // Lifecycle hooks neutralised: a spec that starts a Nest app (`app.init()`) would otherwise run
  // the real onModuleInit, which swaps the mock client for a real ioredis connection to
  // localhost:6379 (slow, machine-dependent, NOAUTH noise, and the data no longer lives in the
  // mock dataset). RedisService's own lifecycle is tested against `new RedisService` directly.
  Object.assign(service, {
    client,
    onModuleInit: () => Promise.resolve(),
    onModuleDestroy: () => Promise.resolve(),
  });
  return service;
}

/** A second RedisService on the same dataset as `service` (another "instance"). */
export function connectSecondInstance(service: RedisService): RedisService {
  const client = (service.getClient() as unknown as MockRedisClient).duplicate();
  return createMockRedisService(client);
}

/**
 * Publish / subscribe client pair on a mock dataset, shaped for @socket.io/redis-adapter.
 * ioredis-mock differs from a real Redis in three ways the adapter touches, shimmed here:
 * `subscribe([channels])` with an array, string payloads arriving as `message` instead of
 * `messageBuffer`, and `PUBSUB NUMSUB` (how many instances listen, so fetchSockets knows how many
 * answers to wait for; `instances` is that number).
 */
export function adapterClients(dataset: MockRedisClient, instances = 2) {
  const pub = dataset.duplicate();
  const sub = dataset.duplicate();
  const subscribe = sub.subscribe.bind(sub) as (...channels: string[]) => Promise<unknown>;
  Object.assign(sub, {
    subscribe: (...channels: Array<string | string[]>) =>
      subscribe(...(channels.flat() as string[])),
  });
  sub.on('message', (channel: string, message: string) =>
    sub.emit('messageBuffer', Buffer.from(channel), Buffer.from(message))
  );
  Object.assign(pub, {
    send_command: (
      _command: string,
      args: string[],
      callback: (error: null, reply: unknown) => void
    ) => callback(null, [args[1], instances]),
  });
  return { pub: pub as never, sub: sub as never };
}

/** A RedisService that is not connected: every consumer must use its in-memory fallback. */
export function createDisconnectedRedisService(): RedisService {
  const service = new RedisService({ get: jest.fn() } as never);
  // Hooks neutralised as in createMockRedisService: `app.init()` must not dial a real Redis.
  Object.assign(service, {
    client: { status: 'end' },
    onModuleInit: () => Promise.resolve(),
    onModuleDestroy: () => Promise.resolve(),
  });
  return service;
}
