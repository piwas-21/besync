import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockForgotPassword = jest.fn();

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Feather: () => <Text>icon</Text> };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../api/auth', () => ({
  __esModule: true,
  default: { forgotPassword: (...a: unknown[]) => mockForgotPassword(...a) },
}));

import { ForgotPasswordScreen } from '../ForgotPasswordScreen';
import { setLocaleForTests } from '../../../i18n';

jest.setTimeout(20000);

const navigation = { navigate: jest.fn(), goBack: jest.fn() };

const renderScreen = () =>
  render(
    <ForgotPasswordScreen
      {...({ navigation, route: { key: 'ForgotPassword', name: 'ForgotPassword' } } as unknown as React.ComponentProps<
        typeof ForgotPasswordScreen
      >)}
    />,
  );

const submit = (email: string) => {
  fireEvent.changeText(screen.getByLabelText('Email'), email);
  fireEvent.press(screen.getByText('Send reset link'));
};

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

describe('ForgotPasswordScreen', () => {
  it('shows the validation message and does not call the API', async () => {
    renderScreen();
    expect(screen.getByRole('header', { name: 'Reset your password' })).toBeTruthy();
    fireEvent.press(screen.getByText('Send reset link'));
    expect(await screen.findByText('Email is required')).toBeTruthy();
    expect(mockForgotPassword).not.toHaveBeenCalled();
  });

  it('calls forgotPassword with the email and then shows the check-your-email state', async () => {
    mockForgotPassword.mockResolvedValue(undefined);
    renderScreen();
    submit('a@b.co');
    await waitFor(() => expect(mockForgotPassword).toHaveBeenCalledWith('a@b.co'));
    expect(await screen.findByRole('header', { name: 'Check your email' })).toBeTruthy();
    expect(screen.getByText("We've sent password reset instructions to your email address.")).toBeTruthy();
    expect(screen.queryByLabelText('Email')).toBeNull();
  });

  it('goes to Login from the success state', async () => {
    mockForgotPassword.mockResolvedValue(undefined);
    renderScreen();
    submit('a@b.co');
    await screen.findByRole('header', { name: 'Check your email' });
    fireEvent.press(screen.getByText('Back to sign in'));
    expect(navigation.navigate).toHaveBeenCalledWith('Login');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('shows the server error message as it is and stays on the form', async () => {
    mockForgotPassword.mockRejectedValue(new Error('Too many requests. Please wait a minute.'));
    renderScreen();
    submit('a@b.co');
    expect(await screen.findByText('Too many requests. Please wait a minute.')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.queryByText('Check your email')).toBeNull();
  });

  it('goes back to the previous screen from the form', () => {
    renderScreen();
    fireEvent.press(screen.getByText('Back to sign in'));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('renders in Dutch', () => {
    setLocaleForTests('nl');
    renderScreen();
    expect(screen.getByRole('header', { name: 'Wachtwoord opnieuw instellen' })).toBeTruthy();
    expect(screen.getByLabelText('E-mail')).toBeTruthy();
    expect(screen.getByText('Verstuur resetlink')).toBeTruthy();
  });
});
