/**
 * BeSync Notifications API Service
 * Device-token registration and push preferences (backend: core-api notifications domain).
 */

import apiClient from './client';

export type DevicePlatform = 'ios' | 'android';

export interface NotificationPreferences {
  newMatch: boolean;
  newMessage: boolean;
}

export const notificationsApi = {
  registerDevice: async (token: string, platform: DevicePlatform): Promise<void> => {
    await apiClient.post('/notifications/devices', { token, platform });
  },

  /** `timeoutMs` bounds the call (used on logout, which must not hang). */
  unregisterDevice: async (token: string, timeoutMs?: number): Promise<void> => {
    // The token goes in the body, not the URL path, so it stays out of access logs.
    await apiClient.post(
      '/notifications/devices/unregister',
      { token },
      timeoutMs ? { timeout: timeoutMs } : undefined,
    );
  },

  getPreferences: async (): Promise<NotificationPreferences> => {
    const response = await apiClient.get<NotificationPreferences>('/notifications/preferences');
    return response.data;
  },

  updatePreferences: async (
    changes: Partial<NotificationPreferences>,
  ): Promise<NotificationPreferences> => {
    const response = await apiClient.patch<NotificationPreferences>(
      '/notifications/preferences',
      changes,
    );
    return response.data;
  },
};
