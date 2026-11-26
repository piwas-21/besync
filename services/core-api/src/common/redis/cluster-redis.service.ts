/**
 * Cluster Redis Service
 *
 * The two long-lived Redis connections every multi-instance feature shares: one for publishing,
 * one in subscriber mode (a connection that subscribed can issue no other commands). Used by the
 * Socket.IO Redis adapter and by {@link ClusterEventBus}.
 *
 * "Cluster mode" is on exactly when REDIS_URL is set. Unset (development, test) there are no
 * connections and every consumer falls back to in-process behaviour; production-like startup
 * refuses to run without it (see assertRedisConfigured).
 *
 * @module Common/Redis
 */

import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { redisRetryDelayMs, resolveRedisUrl } from './redis-config';

export interface ClusterRedisClients {
  pub: Redis;
  sub: Redis;
}

@Injectable()
export class ClusterRedisService implements OnApplicationShutdown {
  private readonly logger = new Logger(ClusterRedisService.name);
  private clients?: ClusterRedisClients;

  constructor(private readonly config: ConfigService) {}

  /** True when REDIS_URL is set: this deployment shares state between instances. */
  isEnabled(): boolean {
    return resolveRedisUrl({ REDIS_URL: this.config.get<string>('REDIS_URL') }) !== undefined;
  }

  /**
   * The shared publish / subscribe connections, created on first use. Null when REDIS_URL is not
   * set. Commands issued while the connection is still being established are queued by ioredis.
   */
  getClients(): ClusterRedisClients | null {
    if (this.clients) return this.clients;
    const url = resolveRedisUrl({ REDIS_URL: this.config.get<string>('REDIS_URL') });
    if (!url) return null;

    // Publisher: a command fails after 2 reconnect attempts, so a Redis outage neither hangs
    // callers (fetchSockets, PUBSUB) nor grows the offline queue without bound.
    const pub = this.connect(url, 'publisher', 2);
    // Subscriber: SUBSCRIBE commands must survive the outage (they are re-sent on reconnect), and
    // only a handful are ever issued.
    const sub = this.connect(url, 'subscriber', null);
    this.clients = { pub, sub };
    return this.clients;
  }

  /** True only while BOTH connections are ready: publishing and receiving both work. */
  isReady(): boolean {
    return this.clients?.pub.status === 'ready' && this.clients?.sub.status === 'ready';
  }

  /**
   * Closed on application SHUTDOWN, which Nest runs after the HTTP and Socket.IO servers were
   * disposed (destroy hooks run before): the adapter must not lose its connections while sockets
   * are still closing.
   */
  async onApplicationShutdown(): Promise<void> {
    const clients = this.clients;
    this.clients = undefined;
    if (!clients) return;
    await Promise.all(
      [clients.pub, clients.sub].map((client) => client.quit().catch(() => client.disconnect()))
    );
  }

  private connect(url: string, role: string, maxRetriesPerRequest: number | null): Redis {
    const client = new Redis(url, {
      retryStrategy: (times) => redisRetryDelayMs(times, process.env),
      // null: commands wait for the reconnect (subscriber); a number: they fail after that many
      // reconnect attempts (publisher). The adapter side swallows publish rejections, see redis-io.adapter.
      maxRetriesPerRequest,
    });
    client.on('error', (error) => this.logger.error(`Redis ${role} error: ${error.message}`));
    client.on('ready', () => this.logger.log(`Redis ${role} connection ready`));
    return client;
  }
}
