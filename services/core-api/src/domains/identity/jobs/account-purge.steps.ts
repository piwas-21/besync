/**
 * Account purge: constants, types and the two short transactions (steps A and C) of one purge.
 * The orchestration lives in account-purge.job.ts; see its header for the full design.
 *
 * @module Identity/Gdpr
 */

import type { Prisma } from '../../../../prisma/generated/prisma/client';

/** Accounts handled per database round trip. */
export const PURGE_BATCH_SIZE = 50;
/** Upper bound per run; the rest waits for the next run (accounts are removed as they are done). */
export const PURGE_MAX_PER_RUN = 1000;
/** Both transactions are short (R2 runs between them); this is only a safety net (ms). */
const PURGE_TX_TIMEOUT_MS = 30_000;
export const TX_OPTIONS = { timeout: PURGE_TX_TIMEOUT_MS, maxWait: 10_000 };

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** R2 "folders" that hold per-user objects (see StorageService key generators). */
export const USER_STORAGE_PREFIXES = ['photos', 'staging', 'voice', 'verification'] as const;

export interface PurgeSummary {
  /** Accounts found past the grace period (this run). */
  candidates: number;
  purged: number;
  /** Reactivated or locked by another instance between listing and purging: left alone. */
  skipped: number;
  failed: number;
  r2Objects: number;
  /** pause log rows deleted */
  pauseRows: number;
  /** txn/refund markers and processed webhook ids kept with app_user_id = NULL */
  anonymizedPaymentRows: number;
}

export type BeginOutcome = { status: 'skipped' } | { status: 'started'; email: string };

export type FinishOutcome =
  { status: 'skipped' } | { status: 'purged'; pauseRows: number; anonymizedPaymentRows: number };

interface LockedUserRow {
  email: string;
  account_status: string;
  deleted_at: Date | null;
  purge_started_at: Date | null;
}

export function emptySummary(): PurgeSummary {
  return {
    candidates: 0,
    purged: 0,
    skipped: 0,
    failed: 0,
    r2Objects: 0,
    pauseRows: 0,
    anonymizedPaymentRows: 0,
  };
}

/** `SELECT ... FOR UPDATE SKIP LOCKED`: undefined when the row is gone or another instance holds it. */
export async function lockUser(
  tx: Prisma.TransactionClient,
  userId: string
): Promise<LockedUserRow | undefined> {
  const rows = await tx.$queryRaw<LockedUserRow[]>`
    SELECT "email", "account_status"::text AS "account_status", "deleted_at", "purge_started_at"
    FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE SKIP LOCKED`;
  return rows[0];
}

/** Step A: re-check under the lock and stamp purge_started_at (resuming keeps the first stamp). */
export async function beginPurge(
  tx: Prisma.TransactionClient,
  userId: string,
  now: Date,
  cutoff: Date
): Promise<BeginOutcome> {
  const row = await lockUser(tx, userId);
  if (!row || row.account_status !== 'DELETED' || !row.deleted_at) {
    return { status: 'skipped' };
  }
  // A purge that already started is resumed whatever the clock says; a new one needs the cutoff.
  if (!row.purge_started_at) {
    if (row.deleted_at.getTime() > cutoff.getTime()) {
      return { status: 'skipped' };
    }
    await tx.user.update({ where: { id: userId }, data: { purgeStartedAt: now } });
  }
  return { status: 'started', email: row.email };
}

/** Step C: the account must still be DELETED and claimed; then the rows go. */
export async function finishPurge(
  tx: Prisma.TransactionClient,
  userId: string
): Promise<FinishOutcome> {
  const row = await lockUser(tx, userId);
  if (!row || row.account_status !== 'DELETED' || !row.purge_started_at) {
    return { status: 'skipped' };
  }

  // Rows no foreign key reaches
  await tx.soulIdChallenge.deleteMany({ where: { userId } });
  await tx.emailVerificationToken.deleteMany({ where: { userId } });
  await tx.passwordResetToken.deleteMany({ where: { userId } });
  await tx.dailyPicks.deleteMany({ where: { userId } });
  await tx.shadowProfile.deleteMany({ where: { userId } });
  await tx.referral.deleteMany({
    where: { OR: [{ referrerId: userId }, { refereeId: userId }] },
  });
  await tx.voiceSession.deleteMany({ where: { OR: [{ user1Id: userId }, { user2Id: userId }] } });
  await tx.relationship.deleteMany({ where: { OR: [{ user1Id: userId }, { user2Id: userId }] } });

  // Pause log goes; the one-grant / refund markers stay, anonymised
  const pause = await tx.paymentWebhookEvent.deleteMany({
    where: { id: { startsWith: `pause:${userId}:` } },
  });
  const anonymized = await tx.paymentWebhookEvent.updateMany({
    where: { appUserId: userId },
    data: { appUserId: null },
  });

  // The user; ON DELETE CASCADE removes everything that has a foreign key
  await tx.user.delete({ where: { id: userId } });

  return { status: 'purged', pauseRows: pause.count, anonymizedPaymentRows: anonymized.count };
}

/** Error class and Prisma/Node code only: messages can embed row values. */
export function describePurgeError(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  const name = error instanceof Error ? error.name : typeof error;
  return typeof code === 'string' ? `${name} (${code})` : name;
}
