/**
 * Result and input shapes of the Sync Signal service.
 */

import type { SignalTargetType } from '../dto/sync-signal.dto';
import type { OpeningContext, OpeningItem } from './like-opening-context';

/** The photo or prompt a signal was sent from (T-214). */
export interface SignalTarget {
  type: SignalTargetType;
  id: string;
}

export interface SignalResult {
  success: true;
  signalId: string;
  remainingToday: number;
}

export interface ReceivedSignal {
  id: string;
  fromUserId: string;
  message: string;
  createdAt: Date;
  senderName?: string;
  senderPhoto?: string;
  targetType: SignalTargetType | null;
  targetId: string | null;
  /** The reacted photo or prompt, only when it still exists and belongs to the receiver. */
  item?: OpeningItem;
}

export interface AcceptSignalResult {
  success: true;
  matchId: string;
  conversationId: string;
  openingContext?: OpeningContext;
}

/** What the send transaction decided, returned to apply karma after it commits. */
export interface SendOutcome {
  signalId: string;
  todaySentCount: number;
  receivedLast24h: number;
}
