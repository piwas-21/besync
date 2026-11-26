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
 * The adapter publishes without handling the returned promise. The publisher gives up on a command
 * after a few reconnect attempts (bounded offline queue), and an unhandled rejection can take the
 * process down. This view of the client logs a failed publish and resolves 0 (no receivers); every
 * other member is passed through untouched. (The event bus publishes on the raw client and handles
 * rejections itself.)
 */
export function swallowPublishErrors<T extends object>(client: T): T {
  return new Proxy(client, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property === 'publish') {
        return (...args: unknown[]) =>
          (value as (...a: unknown[]) => Promise<number>)
            .apply(target, args)
            .catch((error: Error) => {
              logger.error(`Socket.IO publish failed (Redis unreachable): ${error.message}`);
              return 0;
            });
      }
      return typeof value === 'function' && property !== 'constructor' ? value.bind(target) : value;
    },
  });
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
    server.adapter(createAdapter(swallowPublishErrors(this.clients.pub), this.clients.sub));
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
