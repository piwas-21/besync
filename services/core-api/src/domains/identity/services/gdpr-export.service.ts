/**
 * GDPR Export (Art. 15 access + Art. 20 portability)
 *
 * Builds the complete personal-data export of ONE user. Every query is scoped to that user and
 * every field is copied explicitly (no `...row` spreads), so a column added to a table later can
 * never leak into an export by accident.
 *
 * What it deliberately leaves out:
 *  - secrets: password hash, token version, refresh-token hashes, social `sub`s, push tokens, the
 *    Soul ID token, selfie images (only the verification FLAGS are exported);
 *  - other people's words: messages and sync signals the user RECEIVED (only that they exist, with
 *    the sender's id), reports filed AGAINST the user. Messages the user sent carry the
 *    conversation id and the other participant's id, nothing else about them.
 *
 * The queries live in gdpr-export-queries.ts and the field mapping in gdpr-export-mapper.ts.
 *
 * @module Identity/Gdpr
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { VaultService } from '../../connection/services/vault.service';
import { MESSAGE_EXPORT_LIMIT, fetchExportRows, findExportUser } from './gdpr-export-queries';
import { buildExportData } from './gdpr-export-mapper';

export { MESSAGE_EXPORT_LIMIT } from './gdpr-export-queries';

@Injectable()
export class GdprExportService {
  private readonly logger = new Logger(GdprExportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: VaultService
  ) {}

  async build(userId: string): Promise<Record<string, unknown>> {
    const user = await findExportUser(this.prisma, userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const rows = await fetchExportRows(this.prisma, userId, () => this.readVault(userId));

    const sentMessages = rows[7];
    const messagesTruncated = sentMessages.length > MESSAGE_EXPORT_LIMIT;
    const keptMessages = sentMessages.slice(0, MESSAGE_EXPORT_LIMIT).reverse();
    const messages = await this.maskReadState(userId, user.readReceipts, keptMessages);

    const exportData = buildExportData({ userId, user, rows, messages, messagesTruncated });

    this.logger.log(`User data exported for ${userId}`);
    return exportData;
  }

  /**
   * T-140: `isRead` is the reader's own state, and the chat API shows the sender a receipt only
   * when BOTH people have read receipts on (T-121 D4). The export masks it the same way, so it
   * never tells the sender more than the app does. One batched lookup of the peers, none when
   * nothing needs it (the user's own setting is off, or no sent message is read).
   */
  private async maskReadState<
    M extends { isRead: boolean; conversation: { match: { user1Id: string; user2Id: string } } },
  >(userId: string, ownReceiptsOn: boolean, rows: M[]): Promise<M[]> {
    const peerOf = (m: M) =>
      m.conversation.match.user1Id === userId
        ? m.conversation.match.user2Id
        : m.conversation.match.user1Id;
    if (!ownReceiptsOn) return rows.map((m) => ({ ...m, isRead: false }));
    if (!rows.some((m) => m.isRead)) return rows;

    const peerIds = [...new Set(rows.filter((m) => m.isRead).map(peerOf))];
    const off = await this.prisma.user.findMany({
      where: { id: { in: peerIds }, readReceipts: false },
      select: { id: true },
    });
    const peersOff = new Set(off.map((u) => u.id));
    return rows.map((m) => (m.isRead && peersOff.has(peerOf(m)) ? { ...m, isRead: false } : m));
  }

  /**
   * The owner's decrypted Vault. An unreadable vault (rotated-away key, corruption) must not make
   * the whole export fail: it is reported as unreadable and logged by the Vault service.
   */
  private async readVault(userId: string): Promise<Record<string, unknown> | null> {
    try {
      const vault = await this.vault.getVault(userId);
      if (!vault) return null;
      return {
        dealbreakers: vault.dealbreakers,
        migratedToFiltersAt: vault.migratedToFiltersAt,
        createdAt: vault.createdAt,
        updatedAt: vault.updatedAt,
      };
    } catch {
      this.logger.error(`Vault of user ${userId} could not be decrypted for the export`);
      return { readable: false };
    }
  }
}
