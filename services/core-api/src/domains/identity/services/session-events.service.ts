/**
 * Session Events
 *
 * Tiny in-process event bus (same pattern as SafetyEventsService) so the chat
 * gateway can close sockets when a session is revoked, without the identity
 * domain depending on the communication domain.
 *
 * @module Identity/Sessions
 */

import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';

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
  private readonly emitter = new EventEmitter();

  emitSessionRevoked(event: SessionRevokedEvent): void {
    this.emitter.emit(SESSION_REVOKED, event);
  }

  onSessionRevoked(listener: (event: SessionRevokedEvent) => void): void {
    this.emitter.on(SESSION_REVOKED, listener);
  }
}
