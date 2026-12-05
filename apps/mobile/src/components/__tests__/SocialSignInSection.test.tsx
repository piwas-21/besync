import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockSocialLogin = jest.fn();
const mockGetCurrentUser = jest.fn();
const mockHasStoredToken = jest.fn();

jest.mock('../../api/auth', () => ({
  __esModule: true,
  default: {
    hasStoredToken: (...a: unknown[]) => mockHasStoredToken(...a),
    getCurrentUser: (...a: unknown[]) => mockGetCurrentUser(...a),
    socialLogin: (...a: unknown[]) => mockSocialLogin(...a),
    login: jest.fn(),
    register: jest.fn(),
    logout: jest.fn(),
  },
}));
jest.mock('../../api/sessionEvents', () => ({ onSessionEnded: () => () => undefined }));
jest.mock('../../services/timezoneSync', () => ({ syncDeviceTimezone: jest.fn(() => Promise.resolve()) }));
jest.mock('../../services/chatSocket', () => ({ disconnectChatSocket: jest.fn() }));
jest.mock('../../services/monitoring', () => ({
  setMonitoringUser: jest.fn(),
  clearMonitoringUser: jest.fn(),
}));
jest.mock('../../services/purchases', () => ({ loginPurchases: jest.fn(), logoutPurchases: jest.fn() }));
jest.mock('../../services/notifications', () => ({
  registerPushToken: jest.fn(),
  unregisterPushToken: jest.fn(),
}));
jest.mock('../../services/analytics', () => ({
  resetAnalytics: jest.fn(),
  syncAnalyticsConsent: jest.fn(),
}));
jest.mock('../../services/safetyEvents', () => ({ clearBlockedUsers: jest.fn() }));

// The provider step: Google is configured, Apple is not available, the user completes Google.
jest.mock('../../services/socialAuth', () => ({
  isGoogleConfigured: () => true,
  isAppleAvailable: async () => false,
  prefetchSocialNonce: jest.fn(async () => undefined),
  registerSocialNonceSurface: jest.fn(() => jest.fn()),
  NONCE_REFRESH_MS: 60000,
  setSocialNonceOwner: jest.fn(),
  signInWithProvider: jest.fn(async () => ({ provider: 'google', idToken: 'google.jwt' })),
}));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationButton: () => null,
  AppleAuthenticationButtonType: { CONTINUE: 1 },
  AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 1 },
}));

import { AuthProvider, useAuth } from '../../contexts/AuthContext';
import { SocialSignInSection } from '../SocialSignInSection';

/** Mirrors what RootNavigator does with the flag: a spinner replaces the whole app while restoring. */
const Gate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isRestoring } = useAuth();
  return isRestoring ? <Text testID="spinner">restoring</Text> : <>{children}</>;
};

const renderApp = () =>
  render(
    <AuthProvider>
      <Gate>
        <SocialSignInSection />
      </Gate>
    </AuthProvider>,
  );

// The first render in a cold jest worker lazily loads react-native and the testing library
// and the error path (several seconds without a warm transform cache, longer under machine load). That one-off cost is
// paid here, under its own generous timeout, so it never eats into an individual test's 5 s budget.
beforeAll(async () => {
  mockHasStoredToken.mockResolvedValue(false);
  mockSocialLogin.mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { message: 'x' } } });
  const warmUp = renderApp();
  fireEvent.press(await screen.findByLabelText('Continue with Google', {}, { timeout: 45000 }));
  await screen.findByText(/already exists/, {}, { timeout: 45000 }); // also loads the error-feedback path
  warmUp.unmount();
  // The warm-up's rejection default must not leak into the tests; each test sets what it needs.
  mockSocialLogin.mockReset();
}, 60000);

beforeEach(() => {
  jest.clearAllMocks();
  mockHasStoredToken.mockResolvedValue(false);
});

describe('social sign-in error feedback', () => {
  it('shows the friendly 409 message and keeps the screen mounted', async () => {
    mockSocialLogin.mockRejectedValue({
      isAxiosError: true,
      response: { status: 409, data: { message: 'An account with this email already exists...' } },
    });
    renderApp();

    const button = await screen.findByLabelText('Continue with Google');

    fireEvent.press(button);

    expect(
      await screen.findByText('An account with this email already exists. Sign in with your password.'),
    ).toBeTruthy();
    // The spinner gate never kicked in: the section (and its error state) was not unmounted
    expect(screen.queryByTestId('spinner')).toBeNull();
    expect(screen.getByLabelText('Continue with Google')).toBeTruthy();
    expect(mockSocialLogin).toHaveBeenCalledWith({ provider: 'google', idToken: 'google.jwt' });
  });

  it('does not raise the restore spinner while a social login is in flight', async () => {
    let reject!: (e: unknown) => void;
    mockSocialLogin.mockReturnValue(new Promise((_, r) => (reject = r)));
    renderApp();

    fireEvent.press(await screen.findByLabelText('Continue with Google'));
    await waitFor(() => expect(mockSocialLogin).toHaveBeenCalled());
    expect(screen.queryByTestId('spinner')).toBeNull(); // would have been shown with the old isLoading flag

    await act(async () => reject({ isAxiosError: true, response: { status: 401, data: { message: 'Your Google account email is not verified' } } }));
    expect(await screen.findByText(/Google email address is not verified/)).toBeTruthy();
  });

  it('shows the spinner only while restoring the stored session at start', async () => {
    let resolveToken!: (v: boolean) => void;
    mockHasStoredToken.mockReturnValue(new Promise<boolean>((r) => (resolveToken = r)));
    renderApp();
    expect(screen.getByTestId('spinner')).toBeTruthy();
    await act(async () => resolveToken(false));
    expect(screen.queryByTestId('spinner')).toBeNull();
  });
});

describe('social sign-in busy coordination with the password form', () => {
  it('greys the provider button out while the parent form is submitting', async () => {
    mockHasStoredToken.mockResolvedValue(false);
    render(
      <AuthProvider>
        <Gate>
          <SocialSignInSection disabled />
        </Gate>
      </AuthProvider>,
    );
    const button = await screen.findByLabelText('Continue with Google');
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(button);
    expect(mockSocialLogin).not.toHaveBeenCalled();
  });

  it('reports busy to the parent while a social sign-in is in flight, then clears it', async () => {
    let reject!: (e: unknown) => void;
    mockSocialLogin.mockReturnValue(new Promise((_, r) => (reject = r)));
    const onBusyChange = jest.fn();
    render(
      <AuthProvider>
        <Gate>
          <SocialSignInSection onBusyChange={onBusyChange} />
        </Gate>
      </AuthProvider>,
    );
    fireEvent.press(await screen.findByLabelText('Continue with Google'));
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(true));
    await act(async () => reject({ isAxiosError: true, response: { status: 409, data: { message: 'x' } } }));
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(false));
  });
});
