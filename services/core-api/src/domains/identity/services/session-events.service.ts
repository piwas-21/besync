/**
 * Session Events
 *
 * Event bus (same pattern as SafetyEventsService) so the chat gateway can close sockets when a
 * session is revoked, without the identity domain depending on the communication domain. Events
 * travel through {@link ClusterEventBus}: the logout request and the socket may be on different
 * instances, so every instance's listeners run. Without Redis they run in-process.
 *
 * @module Identity/Sessions
 */

import { Injectable } from '@nestjs/common';
import { ClusterEventBus } from '../../../common/redis/cluster-event-bus';

/**
 * A session ended. With `sessionId` (the refresh-token family id, `sid` in the access
 * token), only the sockets authenticated in that session must close (single logout);
 * without it, every socket of the user (logout everywhere, password reset, account
 * deletion).
 */
export interface SessionRevokedEvent {
  userId: string;
  sessionId?: string;
}

const SESSION_REVOKED = 'identity.session_revoked';

@Injectable()
export class SessionEventsService {
  constructor(private readonly bus: ClusterEventBus = new ClusterEventBus()) {}

  emitSessionRevoked(event: SessionRevokedEvent): void {
    this.bus.publish(SESSION_REVOKED, event);
  }

  /** Listener runs on every instance; act on the sockets of this instance only. */
  onSessionRevoked(listener: (event: SessionRevokedEvent) => void): void {
    this.bus.subscribe(SESSION_REVOKED, listener);
  }
}
