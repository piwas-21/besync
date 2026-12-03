/**
 * The reporter's own view of their reports: coarse status, no moderation internals.
 *
 * @module Safety
 */

/** What the reporter sees; never the raw moderation state, sanction or notes. */
export type ReportUserStatus = 'received' | 'in_review' | 'reviewed' | 'action_taken';

export interface MyReportItem {
  id: string;
  createdAt: Date;
  reason: string;
  status: ReportUserStatus;
  reviewedAt: Date | null;
  /** Display name the reporter already saw; null when the reported account is deleted. */
  reportedName: string | null;
}

/** Only a review that really changed the account counts as action taken. */
export function userStatus(status: string, action: string | null): ReportUserStatus {
  if (status === 'REVIEWING') return 'in_review';
  if (status === 'RESOLVED' || status === 'DISMISSED') {
    return action && action !== 'NONE' ? 'action_taken' : 'reviewed';
  }
  return 'received';
}

/** Prisma select for the reporter's list: no photo, account state beyond DELETED, sanction or notes. */
export const MY_REPORT_SELECT = {
  id: true,
  createdAt: true,
  reason: true,
  status: true,
  reviewedAt: true,
  action: true,
  reported: {
    select: { accountStatus: true, profile: { select: { displayName: true } } },
  },
} as const;

interface MyReportRow {
  id: string;
  createdAt: Date;
  reason: string;
  status: string;
  reviewedAt: Date | null;
  action: string | null;
  reported: { accountStatus: string; profile: { displayName: string } | null } | null;
}

/**
 * The name is dropped when the account is deleted; suspended and banned accounts keep it so
 * a vanishing name cannot reveal a sanction.
 */
export function toMyReportItem(r: MyReportRow): MyReportItem {
  const deleted = !r.reported || r.reported.accountStatus === 'DELETED';
  return {
    id: r.id,
    createdAt: r.createdAt,
    reason: r.reason,
    status: userStatus(r.status, r.action),
    reviewedAt: r.status === 'RESOLVED' || r.status === 'DISMISSED' ? r.reviewedAt : null,
    reportedName: deleted ? null : (r.reported?.profile?.displayName ?? null),
  };
}
