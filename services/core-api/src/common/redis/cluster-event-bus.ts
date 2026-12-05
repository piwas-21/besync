/**
 * Cluster Event Bus
 *
 * Small pub/sub bus for events that every instance must see, such as "this user was blocked /
 * restricted" or "this session was revoked": the request that causes them is handled by one
 * instance, the sockets they affect may be held by another.
 *
 *  - Cluster mode (REDIS_URL set): `publish` sends the event through Redis; every instance,
 *    including the sender, receives it and runs its own handlers once. A handler therefore acts
 *    on the sockets of its own instance only.
 *  - Single instance (no REDIS_URL): handlers run in-process, synchronously, as before.
 *  - Redis not usable at publish time (publisher OR subscriber connection not ready, or the publish fails): this instance's
 *    handlers run immediately so its own sockets are still handled; the event is still queued for
 *    the other instances (delivered when Redis is back) and marked so the sender does not handle it
 *    a second time.
 *
 * @module Common/Redis
 */

import { Injectable, Logger, Optional } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { ClusterRedisClients, ClusterRedisService } from './cluster-redis.service';

const CHANNEL_PREFIX = 'besync:bus:';
const SUBSCRIBE_RETRY_MAX_MS = 30_000;

type Handler<T> = (payload: T) => void;

/** What travels through Redis. */
interface Envelope {
  /** Instance that published the event. */
  origin: string;
  payload: unknown;
  /** The origin already handled the event itself (Redis was down at publish time). */
  originHandled: boolean;
}

@Injectable()
export class ClusterEventBus {
  private readonly logger = new Logger(ClusterEventBus.name);
  private readonly instanceId = crypto.randomUUID();
  private readonly handlers = new Map<string, Set<Handler<unknown>>>();
  private listening = false;
  private readonly subscribedChannels = new Set<string>();

  constructor(@Optional() private readonly cluster?: ClusterRedisService) {}

  /** Run `handler` for every event published on `channel` by any instance. */
  subscribe<T>(channel: string, handler: Handler<T>): void {
    const existing = this.handlers.get(channel) ?? new Set<Handler<unknown>>();
    existing.add(handler as Handler<unknown>);
    this.handlers.set(channel, existing);
    this.ensureSubscribed(channel);
  }

  /** Publish an event to every instance (this one included). Never throws. */
  publish<T>(channel: string, payload: T): void {
    const clients = this.cluster?.getClients();
    if (!clients) {
      this.deliver(channel, payload);
      return;
    }

    // Up only when BOTH connections work: with a down subscriber this instance would never receive
    // its own event back from Redis.
    const redisUp = clients.pub.status === 'ready' && clients.sub.status === 'ready';
    if (!redisUp) {
      this.logger.warn(`Redis is not connected: handling ${channel} on this instance first`);
      this.deliver(channel, payload);
    }
    const envelope: Envelope = { origin: this.instanceId, payload, originHandled: !redisUp };
    clients.pub
      .publish(CHANNEL_PREFIX + channel, JSON.stringify(envelope))
      .catch((error: Error) => {
        this.logger.error(`Publishing ${channel} through Redis failed: ${error.message}`);
        if (redisUp) this.deliver(channel, payload); // not handled yet: at least this instance's sockets
      });
  }

  private ensureSubscribed(channel: string): void {
    const clients = this.cluster?.getClients();
    if (!clients || this.subscribedChannels.has(channel)) return;
    this.subscribedChannels.add(channel);

    if (!this.listening) {
      this.listening = true;
      clients.sub.on('message', (received: string, message: string) => {
        if (!received.startsWith(CHANNEL_PREFIX)) return; // the Socket.IO adapter shares this connection
        this.receive(received.slice(CHANNEL_PREFIX.length), message);
      });
    }
    this.subscribeWithRetry(clients.sub, channel, 0);
  }

  /** SUBSCRIBE, retried with a growing delay (1 s up to 30 s) until it goes through. */
  private subscribeWithRetry(
    sub: ClusterRedisClients['sub'],
    channel: string,
    attempt: number
  ): void {
    sub.subscribe(CHANNEL_PREFIX + channel).catch((error: Error) => {
      const delay = Math.min(1000 * 2 ** attempt, SUBSCRIBE_RETRY_MAX_MS);
      this.logger.error(
        `Subscribing to ${channel} failed, retrying in ${delay} ms: ${error.message}`
      );
      const timer = setTimeout(() => this.subscribeWithRetry(sub, channel, attempt + 1), delay);
      timer.unref();
    });
  }

  private receive(channel: string, message: string): void {
    try {
      const envelope = JSON.parse(message) as Envelope;
      if (envelope.originHandled && envelope.origin === this.instanceId) return;
      this.deliver(channel, envelope.payload);
    } catch (error) {
      this.logger.error(`Dropped malformed event on ${channel}: ${(error as Error).message}`);
    }
  }

  private deliver(channel: string, payload: unknown): void {
    for (const handler of this.handlers.get(channel) ?? []) {
      try {
        handler(payload);
      } catch (error) {
        this.logger.error(`Handler for ${channel} failed: ${(error as Error).message}`);
      }
    }
  }
}
