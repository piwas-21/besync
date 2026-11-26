/**
 * Socket.IO Redis adapter wiring
 *
 * With several instances behind a load balancer a socket lives on one of them, while the event
 * that must reach it (a message, a block, a logout) can start on another. The Redis adapter
 * makes rooms and broadcasts cluster-wide: `server.to(room).emit`, `fetchSockets`,
 * `socketsLeave` and `disconnectSockets` all cover every instance.
 *
 * Only used in cluster mode (REDIS_URL set); without it Nest's default in-memory adapter stays.
 *
 * @module Common/Redis
 */

import { INestApplicationContext, Logger } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import type { Server, ServerOptions } from 'socket.io';
import { ClusterRedisClients, ClusterRedisService } from './cluster-redis.service';

const logger = new Logger('RedisIoAdapter');

/**
 * The adapter calls these without handling the returned promise: publish (the publisher gives up
 * on a command after a few reconnect attempts, bounded offline queue) and (p)subscribe /
 * (p)unsubscribe on the subscriber connection (which is closed for good once the development
 * retry limit is reached, rejecting the queued SUBSCRIBE with "Connection is closed"). An
 * unhandled rejection takes the process down, so a view of the client logs the failure and
 * resolves 0. Every other member is passed through untouched. (The event bus uses the raw
 * clients and handles rejections itself.)
 */
function swallowRejections<T extends object>(
  client: T,
  methods: ReadonlySet<string | symbol>,
  describeFailure: string
): T {
  return new Proxy(client, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (methods.has(property)) {
        return (...args: unknown[]) =>
          (value as (...a: unknown[]) => Promise<number>)
            .apply(target, args)
            .catch((error: Error) => {
              logger.error(`${describeFailure} (Redis unreachable): ${error.message}`);
              return 0;
            });
      }
      return typeof value === 'function' && property !== 'constructor' ? value.bind(target) : value;
    },
  });
}

const PUBLISH_METHODS = new Set<string | symbol>(['publish']);
const SUBSCRIBE_METHODS = new Set<string | symbol>([
  'subscribe',
  'psubscribe',
  'unsubscribe',
  'punsubscribe',
]);

/** Publisher view for the adapter: a failed publish is logged and resolves 0 (no receivers). */
export function swallowPublishErrors<T extends object>(client: T): T {
  return swallowRejections(client, PUBLISH_METHODS, 'Socket.IO publish failed');
}

/** Subscriber view for the adapter: a failed (un)subscribe is logged and resolves 0. */
export function swallowSubscribeErrors<T extends object>(client: T): T {
  return swallowRejections(client, SUBSCRIBE_METHODS, 'Socket.IO subscribe failed');
}

export class RedisIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly clients: ClusterRedisClients
  ) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;
    server.adapter(
      createAdapter(
        swallowPublishErrors(this.clients.pub),
        swallowSubscribeErrors(this.clients.sub)
      )
    );
    return server;
  }
}

/** The minimal slice of the Nest application this helper needs. */
export interface SocketAdapterHost extends INestApplicationContext {
  useWebSocketAdapter(adapter: IoAdapter): unknown;
}

/**
 * Install the Redis adapter on the application when REDIS_URL is set. Call before the app
 * initialises (before `listen`). Returns whether the adapter was installed.
 */
export function useRedisSocketAdapter(app: SocketAdapterHost): boolean {
  const clients = app.get(ClusterRedisService).getClients();
  if (!clients) {
    new Logger('Bootstrap').log(
      'REDIS_URL not set: Socket.IO runs single-instance (in-memory adapter)'
    );
    return false;
  }
  app.useWebSocketAdapter(new RedisIoAdapter(app, clients));
  new Logger('Bootstrap').log(
    'Socket.IO Redis adapter enabled (rooms and events are cluster-wide)'
  );
  return true;
}
