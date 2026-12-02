/**
 * Pass undo (T-120): free, one step, no Premium gate.
 *
 * The server keeps the one undoable pass per user in the shared record store
 * (`discovery:last-pass:<userId>`, 24 h). Every pass overwrites it, a like deletes it, and an undo
 * consumes it atomically, so there is never more than one step. The feed's exclusion rules are not
 * touched: a pass is still "not a like".
 *
 * An undo only brings a card back while the person is still eligible to be shown: the step is
 * spent either way, and a blocked (either direction), reported, paused, inactive, deleted, liked
 * or matched profile can never come back.
 *
 * @module Connection/Discovery
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import { DISCOVERY_PROFILE_SELECT, toDiscoveryProfile } from './discovery-profile';
import { activeLikeWhere } from './like-exclusion';
import { loadUserDayStart } from './daily-likes';
import type { DiscoveryProfile } from './discovery-profile';

export const NOTHING_TO_UNDO = 'NOTHING_TO_UNDO';
export const UNDO_UNAVAILABLE = 'UNDO_UNAVAILABLE';

const LAST_PASS_TTL_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const lastPassKey = (userId: string): string => `discovery:last-pass:${userId.toLowerCase()}`;

@Injectable()
export class PassUndoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly records: RecordStoreService
  ) {}

  /** Remember this pass as the one undoable step (replaces any earlier one). */
  async record(userId: string, toUserId: string): Promise<void> {
    await this.records.create(
      lastPassKey(userId),
      { toUserId: toUserId.toLowerCase(), passedAt: new Date().toISOString() },
      LAST_PASS_TTL_MS
    );
  }

  /** A like (or a match) ends the undoable step: undo never reverses a like. */
  async clear(userId: string): Promise<void> {
    await this.records.delete(lastPassKey(userId));
  }

  /** Whether an undo would bring someone back right now. Never consumes the step. */
  async isAvailable(userId: string): Promise<boolean> {
    const record = await this.records.get(lastPassKey(userId));
    if (!record?.toUserId) return false;
    return (await this.findEligibleProfile(userId, record.toUserId)) !== null;
  }

  /** Spend the step and return the passed profile in the feed's shape. */
  async undo(userId: string): Promise<{ profile: DiscoveryProfile }> {
    const record = await this.records.consume(lastPassKey(userId));
    if (!record?.toUserId) {
      throw this.notFound('Nothing to undo', NOTHING_TO_UNDO);
    }
    const eligible = await this.findEligibleProfile(userId, record.toUserId);
    if (!eligible) {
      throw this.notFound('That profile is no longer available', UNDO_UNAVAILABLE);
    }
    return { profile: toDiscoveryProfile(eligible.profile, eligible.viewerPosition) };
  }

  private async findEligibleProfile(userId: string, rawToUserId: string) {
    const viewerId = userId.toLowerCase();
    const toUserId = rawToUserId.toLowerCase();
    if (toUserId === viewerId || !UUID.test(toUserId) || !UUID.test(viewerId)) return null;

    // The same "today" as the feed and the daily allowance: the viewer's own day (T-197)
    const dayStart = await loadUserDayStart(this.prisma, viewerId);

    const [profile, viewerPosition, block, report, like, match] = await Promise.all([
      this.prisma.profile.findFirst({
        where: {
          userId: toUserId,
          user: { accountStatus: 'ACTIVE', deletedAt: null, profilePausedAt: null },
        },
        select: DISCOVERY_PROFILE_SELECT,
      }),
      this.prisma.profile.findUnique({
        where: { userId: viewerId },
        select: { latitude: true, longitude: true },
      }),
      this.prisma.block.findFirst({
        where: {
          OR: [
            { blockerUserId: viewerId, blockedUserId: toUserId },
            { blockerUserId: toUserId, blockedUserId: viewerId },
          ],
        },
        select: { id: true },
      }),
      this.prisma.report.findFirst({
        where: { reporterId: viewerId, reportedId: toUserId },
        select: { id: true },
      }),
      this.prisma.like.findFirst({
        where: activeLikeWhere(viewerId, dayStart, toUserId),
        select: { id: true },
      }),
      this.prisma.match.findFirst({
        where: {
          OR: [
            { user1Id: viewerId, user2Id: toUserId },
            { user1Id: toUserId, user2Id: viewerId },
          ],
        },
        select: { id: true },
      }),
    ]);

    if (!profile || block || report || like || match) return null;
    return { profile, viewerPosition };
  }

  private notFound(message: string, code: string): NotFoundException {
    return new NotFoundException({ statusCode: 404, error: 'Not Found', message, code });
  }
}
