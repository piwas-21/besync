import React from 'react';
import type { ReactTestInstance } from 'react-test-renderer';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockLogin = jest.fn();
const mockSocialLogin = jest.fn();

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

/** True when a node sits inside a ScrollView (a pinned footer does not). */
const isInsideScroll = (node: ReactTestInstance | null): boolean => {
  for (let n = node; n; n = n.parent) if ((n.type as unknown) === 'RCTScrollView') return true;
  return false;
};

describe('LoginScreen form', () => {
  it('shows the validation messages and does not call login', async () => {
    renderScreen();
    fireEvent.press(screen.getByText('Sign in'));
    expect(await screen.findByText('Email is required')).toBeTruthy();
    expect(screen.getByText('Password is required')).toBeTruthy();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  const submitWith = async (error: unknown) => {
    mockLogin.mockRejectedValue(error);
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Email'), 'a@b.co');
    fireEvent.changeText(screen.getByLabelText('Password'), 'password123');
    fireEvent.press(screen.getByText('Sign in'));
    await waitFor(() => expect(mockLogin).toHaveBeenCalledWith({ email: 'a@b.co', password: 'password123' }));
  };

  it('calls login with the typed credentials and shows a plain-language message for wrong credentials, never the server text', async () => {
    await submitWith(Object.assign(new Error('Request failed with status code 401'), { response: { status: 401, data: { message: 'Invalid credentials' } } }));
    expect(await screen.findByText("That email and password don't match. Check them and try again.")).toBeTruthy();
    expect(screen.queryByText(/Invalid credentials|status code/)).toBeNull();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('says it cannot reach BeSync when there is no connection', async () => {
    await submitWith(Object.assign(new Error('Network Error'), { isAxiosError: true }));
    expect(await screen.findByText("We can't reach BeSync. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByText('Network Error')).toBeNull();
  });

  it('keeps the sign-in button in the thumb zone: pinned under the form, not inside the scrolling content', async () => {
    renderScreen();
    expect(isInsideScroll(screen.getByTestId('login-submit'))).toBe(false);
    expect(isInsideScroll(screen.getByLabelText('Email'))).toBe(true);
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
