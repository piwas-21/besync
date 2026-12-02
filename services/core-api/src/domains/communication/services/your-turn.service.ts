/**
 * Your-turn service (T-073)
 *
 * A conversation is "your turn" for user U when its match is ACTIVE, both accounts are ACTIVE,
 * nobody blocked anybody, it has at least one message, and the LATEST message was sent by the
 * other user. A brand-new match without messages is "your turn" for nobody.
 *
 * When U has CHAT_YOUR_TURN_CAP or more such conversations, the likes and Sync Signals U sends
 * are refused with 409 YOUR_TURN_LIMIT (enforced by the controllers of POST /discovery/like and
 * POST /sync-signal/send). Replying, closing and reading are never blocked.
 *
 * @module Communication/Chat
 */

import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';

/** Unanswered conversations after which a user must reply or close before liking more people. */
export const CHAT_YOUR_TURN_CAP = 6;
export const YOUR_TURN_LIMIT = 'YOUR_TURN_LIMIT';
/** A conversation waiting this long on the same user gets one quiet reminder. */
export const QUIET_REMINDER_AFTER_DAYS = 5;

/** True when the latest message exists and was not sent by the user. */
export function isYourTurn(lastSenderId: string | null | undefined, userId: string): boolean {
  return typeof lastSenderId === 'string' && lastSenderId !== userId;
}

@Injectable()
export class YourTurnService {
  constructor(private readonly prisma: PrismaService) {}

  /** Number of conversations where it is the user's turn. */
  async countYourTurn(userId: string): Promise<number> {
    const rows = await this.prisma.$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS "count"
      FROM "matches" m
      JOIN "conversations" c ON c."match_id" = m."id"
      JOIN "users" o ON o."id" = CASE WHEN m."user1_id" = ${userId}::uuid THEN m."user2_id" ELSE m."user1_id" END
      JOIN "users" me ON me."id" = ${userId}::uuid
      WHERE (m."user1_id" = ${userId}::uuid OR m."user2_id" = ${userId}::uuid)
        AND m."status" = 'ACTIVE'
        AND o."account_status" = 'ACTIVE' AND o."deleted_at" IS NULL
        AND me."account_status" = 'ACTIVE' AND me."deleted_at" IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM "blocks" b
          WHERE (b."blocker_user_id" = m."user1_id" AND b."blocked_user_id" = m."user2_id")
             OR (b."blocker_user_id" = m."user2_id" AND b."blocked_user_id" = m."user1_id")
        )
        AND (
          SELECT msg."sender_id" FROM "messages" msg
          WHERE msg."conversation_id" = c."id"
          ORDER BY msg."created_at" DESC, msg."id" DESC LIMIT 1
        ) <> ${userId}::uuid`;
    return Number(rows[0]?.count ?? 0);
  }

  /** `{ yourTurnCount, yourTurnCap }` for responses. */
  async getStatus(userId: string): Promise<{ yourTurnCount: number; yourTurnCap: number }> {
    return { yourTurnCount: await this.countYourTurn(userId), yourTurnCap: CHAT_YOUR_TURN_CAP };
  }

  /** Throws 409 YOUR_TURN_LIMIT when the user is at or above the cap. */
  async assertBelowCap(userId: string): Promise<void> {
    const count = await this.countYourTurn(userId);
    if (count >= CHAT_YOUR_TURN_CAP) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message: 'Reply to or close a conversation before reaching out to someone new',
        code: YOUR_TURN_LIMIT,
        yourTurnCount: count,
        cap: CHAT_YOUR_TURN_CAP,
      });
    }
  }
}
