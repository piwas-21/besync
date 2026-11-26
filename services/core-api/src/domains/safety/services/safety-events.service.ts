/**
 * Safety Events
 *
 * Event bus so other domains (e.g. the chat gateway) can react to safety actions without a
 * circular dependency on SafetyService. Events travel through {@link ClusterEventBus}: with
 * several instances, every instance's listeners run (the sockets affected may be held by another
 * instance than the one that handled the admin / block request). Without Redis the listeners
 * run in-process, synchronously.
 */

import { Injectable } from '@nestjs/common';
import { ClusterEventBus } from '../../../common/redis/cluster-event-bus';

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
  constructor(private readonly bus: ClusterEventBus = new ClusterEventBus()) {}

  emitUserBlocked(event: UserBlockedEvent): void {
    this.bus.publish(USER_BLOCKED, event);
  }

  /** Listener runs on every instance; act on the sockets of this instance only. */
  onUserBlocked(listener: (event: UserBlockedEvent) => void): void {
    this.bus.subscribe(USER_BLOCKED, listener);
  }

  emitUserRestricted(event: UserRestrictedEvent): void {
    this.bus.publish(USER_RESTRICTED, event);
  }

  /** Listener runs on every instance; act on the sockets of this instance only. */
  onUserRestricted(listener: (event: UserRestrictedEvent) => void): void {
    this.bus.subscribe(USER_RESTRICTED, listener);
  }
}
