/**
 * BeSync Safety API Service
 * Report and block endpoints (backend: core-api safety domain).
 */

import apiClient from './client';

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
};

/** Friendly message for a failed safety call (429 = hourly report limit). */
export const getSafetyErrorMessage = (err: unknown, fallback: string): string => {
  const status = (err as { response?: { status?: number } })?.response?.status;
  if (status === 429) {
    return "You've sent a lot of reports recently. Please try again later.";
  }
  return fallback;
};

export default safetyApi;
