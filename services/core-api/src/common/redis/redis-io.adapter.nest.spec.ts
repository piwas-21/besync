/**
 * The Redis adapter inside real Nest applications (Fastify + @WebSocketGateway on the /chat
 * namespace, as in production): two apps on one Redis, a socket on app B receives what a gateway
 * on app A emits, and `@WebSocketServer()` (a namespace) supports the `local` / `fetchSockets`
 * calls the chat gateway uses.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  ConnectedSocket,
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { io as connectClient, Socket as ClientSocket } from 'socket.io-client';
import { RedisIoAdapter } from './redis-io.adapter';
import { adapterClients, createMockClient, MockRedisClient } from './testing/mock-redis';

@WebSocketGateway({ namespace: '/chat' })
class ProbeGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  async handleConnection(@ConnectedSocket() client: Socket) {
    const userId = String(client.handshake.query.userId);
    client.data.userId = userId;
    await client.join(`user:${userId}`);
  }
}

const tick = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms));

async function startApp(dataset: MockRedisClient) {
  const moduleRef = await Test.createTestingModule({ providers: [ProbeGateway] }).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useWebSocketAdapter(new RedisIoAdapter(app, adapterClients(dataset)));
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address() as { port: number };
  return {
    app,
    gateway: moduleRef.get(ProbeGateway),
    url: `http://127.0.0.1:${address.port}/chat`,
  };
}

describe('Redis adapter in Nest applications', () => {
  let a: Awaited<ReturnType<typeof startApp>>;
  let b: Awaited<ReturnType<typeof startApp>>;
  const clients: ClientSocket[] = [];

  const connect = async (url: string, userId: string) => {
    const client = connectClient(url, {
      query: { userId },
      reconnection: false,
      transports: ['websocket'],
    });
    await new Promise<void>((resolve, reject) => {
      client.on('connect', () => resolve());
      client.on('connect_error', reject);
    });
    clients.push(client);
    await tick();
    return client;
  };

  beforeEach(async () => {
    const dataset = createMockClient();
    a = await startApp(dataset);
    b = await startApp(dataset);
    await tick();
  });

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.disconnect());
    await Promise.all([a.app.close(), b.app.close()]);
  });

  it('the gateway on app A reaches a socket connected to app B', async () => {
    const onB = await connect(b.url, 'u2');
    const received = new Promise((resolve) => onB.on('new_message', resolve));

    a.gateway.server.to('user:u2').emit('new_message', { id: 'm1' });

    await expect(received).resolves.toEqual({ id: 'm1' });
  });

  it('fetchSockets from app A sees app B sockets; `local` sees only its own', async () => {
    await connect(b.url, 'u3');
    await connect(a.url, 'u3');

    const everywhere = await a.gateway.server.in('user:u3').fetchSockets();
    const here = await a.gateway.server.local.in('user:u3').fetchSockets();

    expect(everywhere).toHaveLength(2);
    expect(here).toHaveLength(1);
  });

  it('disconnectSockets from app A closes the socket held by app B', async () => {
    const onB = await connect(b.url, 'u4');
    const closed = new Promise((resolve) => onB.on('disconnect', resolve));

    a.gateway.server.in('user:u4').disconnectSockets(true);

    await expect(closed).resolves.toBeDefined();
  });
});
