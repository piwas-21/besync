/**
 * Chat Gateway - two instances behind one Redis
 *
 * The safety / session events are raised on the instance that handles the HTTP request (an admin
 * ban, a block, a logout) while the sockets may be held by another instance. Both gateways
 * receive the event through the cluster bus and act on their OWN sockets only (`server.local`),
 * so every socket is handled exactly once. Without Redis the same wiring stays in-process.
 */

import { ChatGateway, SESSION_REVOKED, WS_EVENTS, ACCOUNT_RESTRICTED } from './chat.gateway';
import { AppVersionPolicy } from '../../../common/app-version/app-version.policy';
import { SafetyEventsService } from '../../safety/services/safety-events.service';
import { SessionEventsService } from '../../identity/services/session-events.service';
import { ClusterEventBus } from '../../../common/redis/cluster-event-bus';
import {
  ClusterRedisClients,
  ClusterRedisService,
} from '../../../common/redis/cluster-redis.service';
import { createMockClient, MockRedisClient } from '../../../common/redis/testing/mock-redis';

const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

function clusterOn(dataset: MockRedisClient): ClusterRedisService {
  const pub = Object.assign(dataset.duplicate(), { status: 'ready' });
  const sub = Object.assign(dataset.duplicate(), { status: 'ready' });
  const clients = { pub, sub } as unknown as ClusterRedisClients;
  return { getClients: () => clients } as unknown as ClusterRedisService;
}

/** One API instance: a gateway, its events services on the cluster bus, and a fake socket server. */
function buildInstance(bus: ClusterEventBus) {
  const chatService = {
    getConversationIdBetween: jest.fn().mockResolvedValue('c1'),
    getPresencePeerIds: jest.fn().mockResolvedValue([]),
  };
  const safetyEvents = new SafetyEventsService(bus);
  const sessionEvents = new SessionEventsService(bus);
  const gateway = new ChatGateway(
    chatService as any,
    {} as any,
    {} as any,
    safetyEvents,
    {} as any,
    {} as any,
    sessionEvents,
    new AppVersionPolicy({})
  );
  const localEmit = jest.fn();
  const local = {
    to: jest.fn().mockReturnValue({ emit: localEmit }),
    in: jest.fn().mockReturnValue({
      disconnectSockets: jest.fn(),
      socketsLeave: jest.fn(),
      fetchSockets: jest.fn().mockResolvedValue([]),
    }),
  };
  // `server.to` / `server.in` are the cluster-wide operators: they must NOT be used for the events
  const server = { local, to: jest.fn(), in: jest.fn() };
  (gateway as any).server = server;
  gateway.afterInit();
  return { gateway, safetyEvents, sessionEvents, server, local, localEmit, chatService };
}

describe('ChatGateway across two instances', () => {
  let a: ReturnType<typeof buildInstance>;
  let b: ReturnType<typeof buildInstance>;

  beforeEach(async () => {
    const dataset = createMockClient();
    a = buildInstance(new ClusterEventBus(clusterOn(dataset)));
    b = buildInstance(new ClusterEventBus(clusterOn(dataset)));
    await tick(); // subscriptions in place
  });

  it('an admin ban raised on instance A closes the sockets held by instance B (and A) exactly once each', async () => {
    a.safetyEvents.emitUserRestricted({ userId: 'u9', status: 'BANNED' });
    await tick();

    for (const instance of [a, b]) {
      expect(instance.local.to).toHaveBeenCalledWith('user:u9');
      expect(instance.localEmit).toHaveBeenCalledTimes(1);
      expect(instance.localEmit).toHaveBeenCalledWith(
        WS_EVENTS.ERROR,
        expect.objectContaining({ code: ACCOUNT_RESTRICTED })
      );
      expect(instance.local.in).toHaveBeenCalledWith('user:u9');
      expect(instance.local.in().disconnectSockets).toHaveBeenCalledTimes(1);
      expect(instance.local.in().disconnectSockets).toHaveBeenCalledWith(true);
      // never the cluster-wide operators: that would repeat the action once per instance
      expect(instance.server.to).not.toHaveBeenCalled();
      expect(instance.server.in).not.toHaveBeenCalled();
    }
  });

  it('a logout-everywhere raised on B closes the sockets of every instance', async () => {
    b.sessionEvents.emitSessionRevoked({ userId: 'u9' });
    await tick();

    for (const instance of [a, b]) {
      expect(instance.localEmit).toHaveBeenCalledWith(
        WS_EVENTS.ERROR,
        expect.objectContaining({ code: SESSION_REVOKED })
      );
      expect(instance.local.in().disconnectSockets).toHaveBeenCalledWith(true);
    }
  });

  it('a single-session logout closes only that session, on whichever instance holds it', async () => {
    const mine = { data: { sid: 'sess-1' }, emit: jest.fn(), disconnect: jest.fn() };
    const otherDevice = { data: { sid: 'sess-2' }, emit: jest.fn(), disconnect: jest.fn() };
    // the socket of sess-1 is held by instance B only
    b.local.in().fetchSockets.mockResolvedValue([mine, otherDevice]);

    a.sessionEvents.emitSessionRevoked({ userId: 'u9', sessionId: 'sess-1' });
    await tick();

    expect(mine.disconnect).toHaveBeenCalledWith(true);
    expect(mine.emit).toHaveBeenCalledWith(
      WS_EVENTS.ERROR,
      expect.objectContaining({ code: SESSION_REVOKED })
    );
    expect(otherDevice.disconnect).not.toHaveBeenCalled();
    expect(a.local.in().disconnectSockets).not.toHaveBeenCalled();
  });

  it('a block raised on A evicts both users from the conversation room on B as well', async () => {
    a.safetyEvents.emitUserBlocked({ blockerUserId: 'u1', blockedUserId: 'u2' });
    await tick();

    for (const instance of [a, b]) {
      expect(instance.local.in).toHaveBeenCalledWith('user:u1');
      expect(instance.local.in).toHaveBeenCalledWith('user:u2');
      expect(instance.local.in().socketsLeave).toHaveBeenCalledWith('conversation:c1');
    }
  });
});

describe('ChatGateway on a single instance (no REDIS_URL)', () => {
  it('the same events are handled in-process and synchronously, on the local sockets', () => {
    const instance = buildInstance(new ClusterEventBus());

    instance.safetyEvents.emitUserRestricted({ userId: 'u9', status: 'SUSPENDED' });

    expect(instance.local.to).toHaveBeenCalledWith('user:u9');
    expect(instance.local.in().disconnectSockets).toHaveBeenCalledWith(true);
  });
});
