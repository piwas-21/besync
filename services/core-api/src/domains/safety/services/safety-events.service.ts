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

/** An admin suspended or banned the user. */
export interface UserRestrictedEvent {
  userId: string;
  status: 'SUSPENDED' | 'BANNED';
}

const USER_BLOCKED = 'safety.user_blocked';
const USER_RESTRICTED = 'safety.user_restricted';

@Injectable()
export class SafetyEventsService {
  private readonly emitter = new EventEmitter();

  emitUserBlocked(event: UserBlockedEvent): void {
    this.emitter.emit(USER_BLOCKED, event);
  }

  onUserBlocked(listener: (event: UserBlockedEvent) => void): void {
    this.emitter.on(USER_BLOCKED, listener);
  }

  emitUserRestricted(event: UserRestrictedEvent): void {
    this.emitter.emit(USER_RESTRICTED, event);
  }

  onUserRestricted(listener: (event: UserRestrictedEvent) => void): void {
    this.emitter.on(USER_RESTRICTED, listener);
  }
}
