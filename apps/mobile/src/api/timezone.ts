/**
 * BeSync device timezone API (backend: core-api identity, T-197).
 * The server counts "today" (the daily like allowance) from midnight in this zone.
 */

import apiClient from './client';

export interface TimezoneState {
  /** The zone the server now holds; it can differ from the one sent when the change was ignored. */
  timezone: string | null;
  /** False when the server ignored the change (same zone, or a change within the last 24 h). */
  changed: boolean;
}

export const timezoneApi = {
  /** PUT /profile/timezone. 400 TIMEZONE_INVALID for an unknown zone. */
  set: async (timezone: string): Promise<TimezoneState> => {
    const response = await apiClient.put<TimezoneState>('/profile/timezone', { timezone });
    return response.data;
  },
};
