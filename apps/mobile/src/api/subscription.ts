/**
 * BeSync Subscription API Service
 * Server is the source of truth for premium status (backend: core-api subscription domain).
 */

import apiClient from './client';

// Contract decision: while the pass is frozen (paused) the server returns
// isPremium: false, isFrozen: true, remainingDays: n. The UI must therefore treat
// `isPremium || isFrozen` as "has a pass" and offer Resume instead of the paywall.
export interface SubscriptionStatus {
  isPremium: boolean;
  tier: string;
  expiresAt: string | null;
  store: 'APP_STORE' | 'PLAY_STORE' | null;
  isFrozen: boolean;
  remainingDays: number | null;
  freezesLeft: number;
  autoRenew: false;
  limits: { syncSignalsPerDay: number; dailyPicks: number };
}

export const getSubscriptionErrorMessage = (err: unknown, fallback: string): string => {
  const message = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (typeof message === 'string' && message.length > 0) return message;
  if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  return fallback;
};

export const subscriptionApi = {
  getMe: async (): Promise<SubscriptionStatus> => {
    const response = await apiClient.get<SubscriptionStatus>('/subscription/me');
    return response.data;
  },
  sync: async (): Promise<SubscriptionStatus> => {
    const response = await apiClient.post<SubscriptionStatus>('/subscription/sync');
    return response.data;
  },
  pause: async (): Promise<SubscriptionStatus> => {
    const response = await apiClient.post<SubscriptionStatus>('/subscription/pause');
    return response.data;
  },
  resume: async (): Promise<SubscriptionStatus> => {
    const response = await apiClient.post<SubscriptionStatus>('/subscription/resume');
    return response.data;
  },
};

export default subscriptionApi;
