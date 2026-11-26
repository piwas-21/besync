/**
 * BeSync Sync Signal API Service (backend: core-api connection/sync-signal).
 */

import apiClient from './client';

export interface SendSyncSignalResponse {
  success: boolean;
  signalId: string;
  remainingToday?: number;
}

export interface ReceivedSyncSignal {
  id: string;
  fromUserId: string;
  message: string;
  createdAt: string;
  senderName?: string;
  senderPhoto?: string;
}

export interface RemainingSyncSignals {
  remaining: number;
  dailyLimit: number;
  isPremium: boolean;
}

export const syncSignalApi = {
  send: async (toUserId: string, message: string): Promise<SendSyncSignalResponse> => {
    const response = await apiClient.post<SendSyncSignalResponse>('/sync-signal/send', {
      toUserId,
      message,
    });
    return response.data;
  },

  getReceived: async (): Promise<ReceivedSyncSignal[]> => {
    const response = await apiClient.get<ReceivedSyncSignal[]>('/sync-signal/received');
    return response.data;
  },

  getRemaining: async (): Promise<RemainingSyncSignals> => {
    const response = await apiClient.get<RemainingSyncSignals>('/sync-signal/remaining');
    return response.data;
  },
};

export default syncSignalApi;
