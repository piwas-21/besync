/**
 * Chat Gateway - session revocation: tokenVersion check at the handshake, sockets closed
 * on logout / logout-everywhere, WebSocket CORS from the same config as REST.
 */

import { ChatGateway, SESSION_REVOKED, WS_EVENTS } from './chat.gateway';
import { AppVersionPolicy } from '../../../common/app-version/app-version.policy';
import { SafetyEventsService } from '../../safety/services/safety-events.service';
import { SessionEventsService } from '../../identity/services/session-events.service';

describe('ChatGateway session revocation', () => {
  const chatService = {
    isAccountActive: jest.fn(),
    getPresencePeerIds: jest.fn(),
  };
  const jwtService = { verify: jest.fn() };
  const blacklist = { isBlacklisted: jest.fn(), isFamilyRevoked: jest.fn() };
  const authService = { isSessionCurrent: jest.fn() };
  const notifications = { notifyNewMessage: jest.fn() };
  let sessionEvents: SessionEventsService;
  let gateway: ChatGateway;
  let client: any;
  let server: any;
  let room: { emit: jest.Mock; disconnectSockets: jest.Mock; fetchSockets: jest.Mock };

  beforeEach(() => {
    jest.clearAllMocks();
    chatService.getPresencePeerIds.mockResolvedValue([]);
    chatService.isAccountActive.mockResolvedValue(true);
    blacklist.isBlacklisted.mockResolvedValue(false);
    blacklist.isFamilyRevoked.mockResolvedValue(false);
    authService.isSessionCurrent.mockResolvedValue(true);
    sessionEvents = new SessionEventsService();
    gateway = new ChatGateway(
      chatService as any,
      jwtService as any,
      blacklist as any,
      new SafetyEventsService(),
      notifications as any,
      authService as any,
      sessionEvents,
      new AppVersionPolicy({})
    );
    room = {
      emit: jest.fn(),
      disconnectSockets: jest.fn(),
      fetchSockets: jest.fn().mockResolvedValue([]),
    };
    server = {
      to: jest.fn().mockReturnValue({ emit: room.emit }),
      in: jest.fn().mockReturnValue({
        socketsLeave: jest.fn(),
        disconnectSockets: room.disconnectSockets,
        fetchSockets: room.fetchSockets,
      }),
    };
    // Bus-driven actions run on the instance's own sockets (`server.local`); same mock here
    server.local = server;
    (gateway as any).server = server;
    client = {
      id: 's1',
      data: {} as Record<string, unknown>,
      emit: jest.fn(),
      join: jest.fn(),
      disconnect: jest.fn(),
      handshake: { headers: { authorization: 'Bearer tok' }, query: {} },
    };
  });

  describe('handshake tokenVersion check', () => {
    it('passes the tv claim to the session check and accepts a current session', async () => {
      jwtService.verify.mockReturnValue({ sub: 'u1', jti: 'j1', tv: 4, sid: 'sess-1' });

      await gateway.handleConnection(client);

      expect(authService.isSessionCurrent).toHaveBeenCalledWith('u1', 4);
      expect(client.disconnect).not.toHaveBeenCalled();
      expect(client.userId).toBe('u1');
      expect(client.data.sid).toBe('sess-1');
    });

    it('rejects a token of a family revoked by a reuse detection (fid), before any database check', async () => {
      jwtService.verify.mockReturnValue({
        sub: 'u1',
        jti: 'j1',
        tv: 4,
        sid: 'fam-1',
        fid: 'fam-1',
      });
      blacklist.isFamilyRevoked.mockResolvedValue(true);

      await gateway.handleConnection(client);

      expect(blacklist.isFamilyRevoked).toHaveBeenCalledWith('fam-1');
      expect(client.disconnect).toHaveBeenCalled();
      expect(client.join).not.toHaveBeenCalled();
      expect(authService.isSessionCurrent).not.toHaveBeenCalled();
    });

    it('accepts a token whose family is not revoked', async () => {
      jwtService.verify.mockReturnValue({
        sub: 'u1',
        jti: 'j1',
        tv: 4,
        sid: 'fam-2',
        fid: 'fam-2',
      });

      await gateway.handleConnection(client);

      expect(client.disconnect).not.toHaveBeenCalled();
    });

    it('rejects a token whose tokenVersion was bumped (logout everywhere / password reset)', async () => {
      jwtService.verify.mockReturnValue({ sub: 'u1', jti: 'j1', tv: 3 });
      authService.isSessionCurrent.mockResolvedValue(false);

      await gateway.handleConnection(client);

      expect(client.disconnect).toHaveBeenCalled();
      expect(client.join).not.toHaveBeenCalled();
      expect(client.userId).toBeUndefined();
    });

    it('rejects a legacy token without tv', async () => {
      jwtService.verify.mockReturnValue({ sub: 'u1', jti: 'j1' });
      authService.isSessionCurrent.mockResolvedValue(false);

      await gateway.handleConnection(client);

      expect(authService.isSessionCurrent).toHaveBeenCalledWith('u1', undefined);
      expect(client.disconnect).toHaveBeenCalled();
    });
  });

  describe('sockets closed when a session is revoked', () => {
    beforeEach(() => gateway.afterInit());

    it('logout-all / password reset (no session id): tells and closes every socket of the user', () => {
      sessionEvents.emitSessionRevoked({ userId: 'u9' });

      expect(server.to).toHaveBeenCalledWith('user:u9');
      expect(room.emit).toHaveBeenCalledWith(
        WS_EVENTS.ERROR,
        expect.objectContaining({ code: SESSION_REVOKED })
      );
      expect(server.in).toHaveBeenCalledWith('user:u9');
      expect(room.disconnectSockets).toHaveBeenCalledWith(true);
    });

    it('logout (session id): closes only the sockets authenticated in that session', async () => {
      const mine = { data: { sid: 'sess-1' }, emit: jest.fn(), disconnect: jest.fn() };
      const otherDevice = { data: { sid: 'sess-2' }, emit: jest.fn(), disconnect: jest.fn() };
      room.fetchSockets.mockResolvedValue([mine, otherDevice]);

      sessionEvents.emitSessionRevoked({ userId: 'u9', sessionId: 'sess-1' });
      await new Promise((resolve) => setImmediate(resolve));

      expect(server.in).toHaveBeenCalledWith('user:u9');
      expect(mine.emit).toHaveBeenCalledWith(
        WS_EVENTS.ERROR,
        expect.objectContaining({ code: SESSION_REVOKED })
      );
      expect(mine.disconnect).toHaveBeenCalledWith(true);
      expect(otherDevice.disconnect).not.toHaveBeenCalled();
      expect(room.disconnectSockets).not.toHaveBeenCalled();
    });

    it('does not touch other users', () => {
      sessionEvents.emitSessionRevoked({ userId: 'u9' });

      expect(server.in).not.toHaveBeenCalledWith('user:u1');
    });

    it('never throws into the logout request when the socket server fails', async () => {
      room.fetchSockets.mockRejectedValue(new Error('adapter down'));

      expect(() =>
        sessionEvents.emitSessionRevoked({ userId: 'u9', sessionId: 's' })
      ).not.toThrow();
      await new Promise((resolve) => setImmediate(resolve));
    });
  });

  describe('CORS', () => {
    const originalEnv = { ...process.env };
    const corsOrigin = () =>
      Reflect.getMetadata('websockets:gateway_options', ChatGateway).cors.origin as (
        origin: string | undefined,
        cb: (error: Error | null, allow?: boolean) => void
      ) => void;
    const allowed = (origin: string | undefined) => {
      let result: boolean | undefined;
      corsOrigin()(origin, (_error, allow) => {
        result = allow;
      });
      return result;
    };

    afterEach(() => {
      process.env = { ...originalEnv };
    });

    it('allows exactly the CORS_ORIGINS of the REST API in production', () => {
      process.env.NODE_ENV = 'production';
      process.env.CORS_ORIGINS = 'https://app.example.test, https://admin.example.test';

      expect(allowed('https://app.example.test')).toBe(true);
      expect(allowed('https://admin.example.test')).toBe(true);
      expect(allowed('https://evil.example.test')).toBe(false);
      expect(allowed('http://localhost:3000')).toBe(false);
    });

    it('reads the env per request, not once at import time', () => {
      process.env.NODE_ENV = 'production';
      process.env.CORS_ORIGINS = 'https://one.test';
      expect(allowed('https://two.test')).toBe(false);

      process.env.CORS_ORIGINS = 'https://two.test';
      expect(allowed('https://two.test')).toBe(true);
    });

    it('defaults to https://besync.app when NODE_ENV is unset', () => {
      delete process.env.NODE_ENV;
      delete process.env.CORS_ORIGINS;

      expect(allowed('https://besync.app')).toBe(true);
      expect(allowed('http://localhost:8081')).toBe(false);
    });

    it('lets non-browser clients (no Origin header) through', () => {
      process.env.NODE_ENV = 'production';

      expect(allowed(undefined)).toBe(true);
    });

    it('uses the local list in development', () => {
      process.env.NODE_ENV = 'development';

      expect(allowed('http://localhost:8081')).toBe(true);
    });
  });
});
