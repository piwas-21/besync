/**
 * Safety Events
 *
 * Tiny in-process event bus so other domains (e.g. the chat gateway) can react
 * to safety actions without a circular dependency on SafetyService.
 */

import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';

export interface UserBlockedEvent {
  blockerUserId: string;
  blockedUserId: string;
}

const USER_BLOCKED = 'safety.user_blocked';

@Injectable()
export class SafetyEventsService {
  private readonly emitter = new EventEmitter();

  emitUserBlocked(event: UserBlockedEvent): void {
    this.emitter.emit(USER_BLOCKED, event);
  }

  onUserBlocked(listener: (event: UserBlockedEvent) => void): void {
    this.emitter.on(USER_BLOCKED, listener);
  }
}
