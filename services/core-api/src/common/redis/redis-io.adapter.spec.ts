/**
 * Socket.IO Redis adapter - two API "instances" (two real Socket.IO servers) on one Redis
 * (ioredis-mock pub/sub). Proves what the chat gateway relies on across instances: room
 * broadcasts, fetchSockets (presence / push check), disconnectSockets / socketsLeave
 * (restrict / revoke / block) and `server.local` (act on this instance's sockets only).
 */

import { createServer, Server as HttpServer } from 'http';
import { AddressInfo } from 'net';
import { Server } from 'socket.io';
import { io as connectClient, Socket as ClientSocket } from 'socket.io-client';
import { createAdapter } from '@socket.io/redis-adapter';
import * as redisAdapterModule from '@socket.io/redis-adapter';
import { adapterClients, createMockClient, MockRedisClient } from './testing/mock-redis';
import {
  RedisIoAdapter,
  swallowPublishErrors,
  swallowSubscribeErrors,
  useRedisSocketAdapter,
} from './redis-io.adapter';
import { ClusterRedisService } from './cluster-redis.service';

interface Instance {
  http: HttpServer;
  io: Server;
  url: string;
}

async function startInstance(dataset: MockRedisClient): Promise<Instance> {
  const http = createServer();
  const io = new Server(http);
  const { pub, sub } = adapterClients(dataset);
  io.adapter(createAdapter(pub, sub));
  io.of('/chat').on('connection', (socket) => {
    const { userId, session } = socket.handshake.query as Record<string, string>;
    socket.data.userId = userId;
    socket.data.sid = session;
    void socket.join(`user:${userId}`);
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  return { http, io, url: `http://127.0.0.1:${(http.address() as AddressInfo).port}/chat` };
}

const tick = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));

async function connectUser(instance: Instance, userId: string, sid = 's1'): Promise<ClientSocket> {
  const client = connectClient(instance.url, {
    query: { userId, session: sid },
    reconnection: false,
    transports: ['websocket'],
  });
  await new Promise<void>((resolve, reject) => {
    client.on('connect', () => resolve());
    client.on('connect_error', reject);
  });
  await tick(); // let the server-side join finish
  return client;
}

describe('Socket.IO Redis adapter across two instances', () => {
  let a: Instance;
  let b: Instance;
  const clients: ClientSocket[] = [];
  const connect = async (instance: Instance, userId: string, sid?: string) => {
    const client = await connectUser(instance, userId, sid);
    clients.push(client);
    return client;
  };

  beforeEach(async () => {
    const dataset = createMockClient();
    a = await startInstance(dataset);
    b = await startInstance(dataset);
    await tick();
  });

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.close());
    await tick(50); // let the client transports finish closing before the servers go
    await Promise.all(
      [a, b].map((i) => new Promise((resolve) => i.io.close(() => resolve(undefined))))
    );
  });

  it('a room emit on instance A reaches a socket held by instance B', async () => {
    const onB = await connect(b, 'u2');
    const received = new Promise((resolve) => onB.on('new_message', resolve));

    a.io.of('/chat').to('user:u2').emit('new_message', { id: 'm1' });

    await expect(received).resolves.toEqual({ id: 'm1' });
  });

  it('fetchSockets on A sees the sockets (and their data) held by B: presence and push check', async () => {
    await connect(b, 'u2', 'sess-b');
    await connect(a, 'u2', 'sess-a');

    const sockets = await a.io.of('/chat').in('user:u2').fetchSockets();

    expect(sockets.map((s) => s.data.sid).sort()).toEqual(['sess-a', 'sess-b']);
    await expect(a.io.of('/chat').in('user:nobody').fetchSockets()).resolves.toEqual([]);
  });

  it('disconnectSockets on A closes the socket held by B', async () => {
    const onB = await connect(b, 'u3');
    const closed = new Promise((resolve) => onB.on('disconnect', resolve));

    a.io.of('/chat').in('user:u3').disconnectSockets(true);

    await expect(closed).resolves.toBeDefined();
  });

  it('a remote socket from fetchSockets can be told why and closed (session logout)', async () => {
    const onB = await connect(b, 'u4', 'sess-1');
    const other = await connect(b, 'u4', 'sess-2');
    const error = new Promise((resolve) => onB.on('error', resolve));
    const closed = new Promise((resolve) => onB.on('disconnect', resolve));
    let otherClosed = false;
    other.on('disconnect', () => {
      otherClosed = true;
    });

    for (const remote of await a.io.of('/chat').in('user:u4').fetchSockets()) {
      if (remote.data.sid === 'sess-1') {
        remote.emit('error', { code: 'SESSION_REVOKED' });
        remote.disconnect(true);
      }
    }

    await expect(error).resolves.toEqual({ code: 'SESSION_REVOKED' });
    await closed;
    await tick();
    expect(otherClosed).toBe(false);
  });

  it('socketsLeave on A removes the socket on B from a conversation room (block)', async () => {
    const onB = await connect(b, 'u5');
    await b.io.of('/chat').in('user:u5').socketsJoin('conversation:c1');
    const messages: unknown[] = [];
    onB.on('new_message', (m) => messages.push(m));

    a.io.of('/chat').in('user:u5').socketsLeave('conversation:c1');
    await tick();
    a.io.of('/chat').to('conversation:c1').emit('new_message', { id: 'gone' });
    await tick();

    expect(messages).toEqual([]);
  });

  it('`local` only reaches the sockets of the instance it is called on', async () => {
    const onA = await connect(a, 'u6', 'on-a');
    const onB = await connect(b, 'u6', 'on-b');
    const gotA: unknown[] = [];
    const gotB: unknown[] = [];
    onA.on('ping', (m) => gotA.push(m));
    onB.on('ping', (m) => gotB.push(m));

    a.io.of('/chat').local.to('user:u6').emit('ping', 1);
    await tick();

    expect(gotA).toEqual([1]);
    expect(gotB).toEqual([]);
    const localSockets = await a.io.of('/chat').local.in('user:u6').fetchSockets();
    expect(localSockets.map((s) => s.data.sid)).toEqual(['on-a']);
  });

  describe('swallowPublishErrors (the adapter publishes without handling rejections)', () => {
    class FakeClient {
      status = 'ready';
      publish = jest.fn();
      send_command = jest.fn().mockRejectedValue(new Error('Connection is closed'));
    }

    it('a failed publish is logged and resolves 0 instead of rejecting unhandled', async () => {
      const client = new FakeClient();
      client.publish.mockRejectedValue(new Error('Reached the max retries per request limit'));
      const safe = swallowPublishErrors(client);

      await expect(safe.publish('chan', 'msg')).resolves.toBe(0);
      expect(client.publish).toHaveBeenCalledWith('chan', 'msg');
    });

    it('a successful publish passes through, other calls stay on the real client', async () => {
      const client = new FakeClient();
      client.publish.mockResolvedValue(3);
      const safe = swallowPublishErrors(client);

      await expect(safe.publish('chan', 'msg')).resolves.toBe(3);
      expect(safe.status).toBe('ready');
      // awaited calls (PUBSUB NUMSUB for fetchSockets) still REJECT, so callers can fall back
      await expect(safe.send_command('PUBSUB')).rejects.toThrow('Connection is closed');
      expect(safe.constructor.name).toBe('FakeClient'); // the adapter inspects it
    });
  });

  describe('swallowSubscribeErrors (a closed subscriber must not crash the process)', () => {
    class FakeSub {
      status = 'end';
      subscribe = jest.fn().mockRejectedValue(new Error('Connection is closed.'));
      psubscribe = jest.fn().mockRejectedValue(new Error('Connection is closed.'));
      unsubscribe = jest.fn().mockResolvedValue(2);
      on = jest.fn();
    }

    it('a rejected SUBSCRIBE / PSUBSCRIBE is logged and resolves 0', async () => {
      const sub = new FakeSub();
      const safe = swallowSubscribeErrors(sub);

      await expect(safe.subscribe(['a', 'b'])).resolves.toBe(0);
      await expect(safe.psubscribe('chan*')).resolves.toBe(0);
      expect(sub.subscribe).toHaveBeenCalledWith(['a', 'b']);
      expect(sub.psubscribe).toHaveBeenCalledWith('chan*');
    });

    it('a successful call and every other member pass through', async () => {
      const sub = new FakeSub();
      const safe = swallowSubscribeErrors(sub);

      await expect(safe.unsubscribe('a')).resolves.toBe(2);
      safe.on('message', () => undefined);
      expect(sub.on).toHaveBeenCalledWith('message', expect.any(Function));
      expect(safe.status).toBe('end');
    });
  });

  describe('wiring', () => {
    it('createIOServer installs the Redis adapter on the server', async () => {
      const dataset = createMockClient();
      const httpServer = createServer();
      const adapter = new RedisIoAdapter(httpServer as never, {
        pub: dataset as never,
        sub: dataset.duplicate() as never,
      });

      const server = adapter.createIOServer(0) as Server;

      expect(server.of('/chat').adapter.constructor.name).toBe('RedisAdapter');
      await new Promise((resolve) => server.close(() => resolve(undefined)));
    });

    it('createIOServer hands createAdapter the wrapped publisher and subscriber', async () => {
      const spy = jest.spyOn(redisAdapterModule, 'createAdapter');
      const dataset = createMockClient();
      const pub = dataset as never as { publish: jest.Mock };
      const sub = dataset.duplicate() as never as {
        subscribe: jest.Mock;
        psubscribe: jest.Mock;
      };
      const closedError = new Error('Connection is closed.');
      sub.subscribe = jest.fn().mockRejectedValue(closedError);
      sub.psubscribe = jest.fn().mockRejectedValue(closedError);
      const adapter = new RedisIoAdapter(createServer() as never, {
        pub: pub as never,
        sub: sub as never,
      });

      const server = adapter.createIOServer(0) as Server;

      try {
        const [pubArg, subArg] = spy.mock.calls[0] as unknown as [
          unknown,
          { subscribe: (...a: unknown[]) => Promise<unknown> },
        ];
        expect(pubArg).not.toBe(pub);
        expect(subArg).not.toBe(sub);
        // the wrapped subscriber turns the rejection into a resolved 0 instead of an unhandled one
        await expect(subArg.subscribe('chan')).resolves.toBe(0);
      } finally {
        spy.mockRestore();
        await new Promise((resolve) => server.close(() => resolve(undefined)));
      }
    });

    it('useRedisSocketAdapter installs the adapter only when REDIS_URL is set', () => {
      const useWebSocketAdapter = jest.fn();
      const withClients = {
        get: () => ({ getClients: () => ({ pub: createMockClient(), sub: createMockClient() }) }),
        useWebSocketAdapter,
      };
      const withoutClients = {
        get: (token: unknown) => {
          expect(token).toBe(ClusterRedisService);
          return { getClients: () => null };
        },
        useWebSocketAdapter,
      };

      expect(useRedisSocketAdapter(withoutClients as never)).toBe(false);
      expect(useWebSocketAdapter).not.toHaveBeenCalled();
      expect(useRedisSocketAdapter(withClients as never)).toBe(true);
      expect(useWebSocketAdapter).toHaveBeenCalledWith(expect.any(RedisIoAdapter));
    });
  });
});
