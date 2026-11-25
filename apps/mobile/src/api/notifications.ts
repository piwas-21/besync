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

  unregisterDevice: async (token: string): Promise<void> => {
    await apiClient.delete(`/notifications/devices/${encodeURIComponent(token)}`);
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

export default notificationsApi;
