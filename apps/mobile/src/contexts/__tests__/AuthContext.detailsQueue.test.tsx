import React from 'react';
import { act, render } from '@testing-library/react-native';

const mockSetOwner = jest.fn();
jest.mock('../../features/profileDetails/edit/detailsQueueOwner', () => ({
  setDetailsQueueOwner: (...a: unknown[]) => mockSetOwner(...a),
}));
jest.mock('../../features/discover/filters/useClearFiltersOnSignOut', () => ({ useClearFiltersOnSignOut: jest.fn() }));
jest.mock('../../features/completeness/useClearDismissalsOnSignOut', () => ({ useClearDismissalsOnSignOut: jest.fn() }));
jest.mock('../../services/chatSocket', () => ({ disconnectChatSocket: jest.fn() }));
jest.mock('../../services/monitoring', () => ({ setMonitoringUser: jest.fn(), clearMonitoringUser: jest.fn() }));
jest.mock('../../services/purchases', () => ({ loginPurchases: jest.fn(), logoutPurchases: jest.fn() }));
jest.mock('../../services/notifications', () => ({
  registerPushToken: jest.fn(() => Promise.resolve()),
  unregisterPushToken: jest.fn(() => Promise.resolve()),
}));
const mockSyncTimezone = jest.fn(() => Promise.resolve());
jest.mock('../../services/timezoneSync', () => ({ syncDeviceTimezone: () => mockSyncTimezone() }));
jest.mock('../../services/socialAuth', () => ({ setSocialNonceOwner: jest.fn() }));
jest.mock('../../services/analytics', () => ({ resetAnalytics: jest.fn(), syncAnalyticsConsent: jest.fn(() => Promise.resolve()) }));
jest.mock('../../services/safetyEvents', () => ({ clearBlockedUsers: jest.fn() }));
jest.mock('../../api/sessionEvents', () => ({ onSessionEnded: () => () => undefined }));

const mockLogin = jest.fn();
jest.mock('../../api/auth', () => ({
  __esModule: true,
  default: {
    hasStoredToken: () => Promise.resolve(false),
    getCurrentUser: jest.fn(),
    login: (...a: unknown[]) => mockLogin(...a),
    logout: () => Promise.resolve(),
  },
}));

import { AuthProvider, useAuth } from '../AuthContext';

let auth: ReturnType<typeof useAuth>;
const Probe: React.FC = () => {
  auth = useAuth();
  return null;
};

describe('AuthProvider and the details queue owner (T-150)', () => {
  it('follows the user id on login, user switch and logout', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await act(async () => undefined);
    expect(mockSetOwner).toHaveBeenLastCalledWith(null);

    mockLogin.mockResolvedValueOnce({ user: { id: 'A' } });
    await act(async () => {
      await auth.login({ email: 'a@x.nl', password: 'x' } as never);
    });
    expect(mockSetOwner).toHaveBeenLastCalledWith('A');

    mockLogin.mockResolvedValueOnce({ user: { id: 'B' } });
    await act(async () => {
      await auth.login({ email: 'b@x.nl', password: 'x' } as never);
    });
    expect(mockSetOwner).toHaveBeenLastCalledWith('B');

    await act(async () => {
      await auth.logout();
    });
    expect(mockSetOwner).toHaveBeenLastCalledWith(null);
  });

  it('sends the device timezone once per signed-in user, never when signed out (T-197)', async () => {
    mockSyncTimezone.mockClear();
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await act(async () => undefined);
    expect(mockSyncTimezone).not.toHaveBeenCalled();

    mockLogin.mockResolvedValueOnce({ user: { id: 'A' } });
    await act(async () => {
      await auth.login({ email: 'a@x.nl', password: 'x' } as never);
    });
    expect(mockSyncTimezone).toHaveBeenCalledTimes(1);

    await act(async () => {
      await auth.logout();
    });
    expect(mockSyncTimezone).toHaveBeenCalledTimes(1);
  });
});
