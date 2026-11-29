import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockLogin = jest.fn();
const mockSocialLogin = jest.fn();

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Feather: () => <Text>icon</Text> };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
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
  AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 1 },
}));

import { LoginScreen } from '../LoginScreen';
import { setLocaleForTests } from '../../../i18n';

jest.setTimeout(20000); // the first render in a cold jest worker is slow

const navigation = { navigate: jest.fn(), goBack: jest.fn() };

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
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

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
    fireEvent.press(screen.getByText('Sign in'));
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
    fireEvent.press(screen.getByText('Sign in'));

    await waitFor(() => expect(mockLogin).toHaveBeenCalled());
    await waitFor(() => expect(googleState()).toMatchObject({ disabled: true }));
    fireEvent.press(screen.getByLabelText('Continue with Google'));
    expect(mockSocialLogin).not.toHaveBeenCalled();

    await act(async () => resolve());
    await waitFor(() => expect(googleState()).toMatchObject({ disabled: false }));
  });
});

describe('LoginScreen form', () => {
  it('shows the validation messages and does not call login', async () => {
    renderScreen();
    fireEvent.press(screen.getByText('Sign in'));
    expect(await screen.findByText('Email is required')).toBeTruthy();
    expect(screen.getByText('Password is required')).toBeTruthy();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('calls login with the typed credentials and shows a server error unchanged', async () => {
    mockLogin.mockRejectedValue(new Error('Invalid email or password'));
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Email'), 'a@b.co');
    fireEvent.changeText(screen.getByLabelText('Password'), 'password123');
    fireEvent.press(screen.getByText('Sign in'));
    await waitFor(() => expect(mockLogin).toHaveBeenCalledWith({ email: 'a@b.co', password: 'password123' }));
    expect(await screen.findByText('Invalid email or password')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('navigates to Register and ForgotPassword, and back', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Sign up'));
    expect(navigation.navigate).toHaveBeenCalledWith('Register');
    fireEvent.press(screen.getByLabelText('Forgot password?'));
    expect(navigation.navigate).toHaveBeenCalledWith('ForgotPassword');
    fireEvent.press(screen.getByLabelText('Back'));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('renders in Dutch', () => {
    setLocaleForTests('nl');
    renderScreen();
    expect(screen.getByRole('header', { name: 'Fijn dat je er weer bent' })).toBeTruthy();
    expect(screen.getByLabelText('Wachtwoord')).toBeTruthy();
    expect(screen.getByText('Inloggen')).toBeTruthy();
    expect(screen.getByLabelText('Wachtwoord vergeten?')).toBeTruthy();
  });
});
