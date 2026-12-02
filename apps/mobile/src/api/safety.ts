/**
 * BeSync Safety API Service
 * Report and block endpoints (backend: core-api safety domain).
 */

import apiClient from './client';
import { t } from '../i18n';

export type ReportReason =
  | 'FAKE_PROFILE'
  | 'HARASSMENT'
  | 'INAPPROPRIATE_CONTENT'
  | 'SPAM'
  | 'UNDERAGE'
  | 'SCAM'
  | 'OTHER';

export interface BlockResponse {
  id: string;
  blockedUserId: string;
  createdAt: string;
}

export interface BlockedUser {
  blockedUserId: string;
  displayName: string | null;
  createdAt: string;
}

export interface CreateReportData {
  reportedUserId: string;
  reason: ReportReason;
  description?: string;
  conversationId?: string;
}

export interface ReportResponse {
  id: string;
  status: string;
}

export const REPORT_DESCRIPTION_MAX = 1000;

/** What the reporter may see of a report's progress (the server maps the moderation state). */
export type ReportUserStatus = 'received' | 'in_review' | 'reviewed' | 'action_taken';

export interface MyReport {
  id: string;
  createdAt: string;
  reason: ReportReason;
  status: ReportUserStatus;
  reviewedAt: string | null;
  /** Null when the reported account no longer exists. */
  reportedName: string | null;
}

export interface MyReportsPage {
  data: MyReport[];
  meta: { total: number; page: number; limit: number };
}

export const safetyApi = {
  blockUser: async (blockedUserId: string, reason?: string): Promise<BlockResponse> => {
    const response = await apiClient.post<BlockResponse>('/safety/blocks', {
      blockedUserId,
      ...(reason ? { reason } : {}),
    });
    return response.data;
  },

  unblockUser: async (blockedUserId: string): Promise<void> => {
    await apiClient.delete(`/safety/blocks/${encodeURIComponent(blockedUserId)}`);
  },

  listBlocks: async (): Promise<BlockedUser[]> => {
    const response = await apiClient.get<BlockedUser[]>('/safety/blocks');
    return response.data;
  },

  /** Reporting also blocks the reported user server-side. */
  reportUser: async (data: CreateReportData): Promise<ReportResponse> => {
    const response = await apiClient.post<ReportResponse>('/safety/reports', data);
    return response.data;
  },

  /** The caller's own reports, newest first. */
  listMyReports: async (page = 1, limit = 20): Promise<MyReportsPage> => {
    const response = await apiClient.get<MyReportsPage>('/safety/reports/mine', {
      params: { page, limit },
    });
    return response.data;
  },
};

/** Friendly message for a failed safety call (429 = hourly report limit). */
export const getSafetyErrorMessage = (err: unknown, fallback: string): string => {
  const status = (err as { response?: { status?: number } })?.response?.status;
  if (status === 429) {
    return t('errors.report.limit');
  }
  return fallback;
};
