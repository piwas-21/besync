import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockLogin = jest.fn();
const mockSocialLogin = jest.fn();

jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ login: mockLogin, socialLogin: mockSocialLogin }),
}));
jest.mock('../../../services/socialAuth', () => ({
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
  AppleAuthenticationButtonStyle: { WHITE: 0 },
}));

import { LoginScreen } from '../LoginScreen';

jest.setTimeout(20000); // the first render in a cold jest worker is slow

const navigation = { navigate: jest.fn() };

const renderScreen = () =>
  render(
    <LoginScreen
      {...({ navigation, route: { key: 'Login', name: 'Login' } } as unknown as React.ComponentProps<
        typeof LoginScreen
      >)}
    />,
  );

const signInState = () => screen.getByTestId('login-submit').props.accessibilityState;
const googleState = () => screen.getByLabelText('Continue with Google').props.accessibilityState;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('LoginScreen busy coordination', () => {
  it('disables password Sign In while a social sign-in is in flight, then re-enables it', async () => {
    let resolve!: () => void;
    mockSocialLogin.mockReturnValue(new Promise<void>((r) => (resolve = r)));
    renderScreen();

    const google = await screen.findByLabelText('Continue with Google', {}, { timeout: 8000 });
    expect(signInState()).toMatchObject({ disabled: false });

    fireEvent.press(google);
    await waitFor(() => expect(mockSocialLogin).toHaveBeenCalled());
    await waitFor(() => expect(signInState()).toMatchObject({ disabled: true }));
    fireEvent.press(screen.getByText('Sign In'));
    expect(mockLogin).not.toHaveBeenCalled();

    await act(async () => resolve());
    await waitFor(() => expect(signInState()).toMatchObject({ disabled: false }));
  });

  it('disables the social buttons while the password login is submitting', async () => {
    let resolve!: () => void;
    mockLogin.mockReturnValue(new Promise<void>((r) => (resolve = r)));
    renderScreen();
    await screen.findByLabelText('Continue with Google', {}, { timeout: 8000 });

    fireEvent.changeText(screen.getByLabelText('Email'), 'a@b.co');
    fireEvent.changeText(screen.getByLabelText('Password'), 'password123');
    fireEvent.press(screen.getByText('Sign In'));

    await waitFor(() => expect(mockLogin).toHaveBeenCalled());
    await waitFor(() => expect(googleState()).toMatchObject({ disabled: true }));
    fireEvent.press(screen.getByLabelText('Continue with Google'));
    expect(mockSocialLogin).not.toHaveBeenCalled();

    await act(async () => resolve());
    await waitFor(() => expect(googleState()).toMatchObject({ disabled: false }));
  });
});
