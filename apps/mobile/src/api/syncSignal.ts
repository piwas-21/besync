/**
 * BeSync Sync Signal API Service (backend: core-api connection/sync-signal).
 */

import apiClient from './client';

/** The photo or prompt a signal was sent from; the server checks it belongs to the receiver. */
export interface SyncSignalItem {
  targetType: 'photo' | 'prompt';
  targetId: string;
}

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
  send: async (toUserId: string, message: string, item?: SyncSignalItem): Promise<SendSyncSignalResponse> => {
    const response = await apiClient.post<SendSyncSignalResponse>('/sync-signal/send', {
      toUserId,
      message,
      ...(item ?? {}),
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
