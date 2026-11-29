import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockRegister = jest.fn();

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Feather: () => <Text>icon</Text> };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ register: mockRegister }),
}));

import { RegisterScreen } from '../RegisterScreen';
import { setLocaleForTests } from '../../../i18n';

jest.setTimeout(20000);

const navigation = { navigate: jest.fn(), goBack: jest.fn() };

const renderScreen = () =>
  render(
    <RegisterScreen
      {...({ navigation, route: { key: 'Register', name: 'Register' } } as unknown as React.ComponentProps<
        typeof RegisterScreen
      >)}
    />,
  );

const fill = (email: string, password: string, confirm: string) => {
  fireEvent.changeText(screen.getByLabelText('Email'), email);
  fireEvent.changeText(screen.getByLabelText('Password'), password);
  fireEvent.changeText(screen.getByLabelText('Confirm password'), confirm);
};

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

describe('RegisterScreen', () => {
  it('has a header, labelled inputs and a submit button', () => {
    renderScreen();
    expect(screen.getByRole('header', { name: 'Create your account' })).toBeTruthy();
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.getByLabelText('Confirm password')).toBeTruthy();
    expect(screen.getByTestId('register-submit').props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('shows the validation messages and does not call register', async () => {
    renderScreen();
    fireEvent.press(screen.getByText('Create account'));
    expect(await screen.findByText('Email is required')).toBeTruthy();
    expect(screen.getByText('Password is required')).toBeTruthy();
    expect(screen.getByText('Please confirm your password')).toBeTruthy();
    expect(mockRegister).not.toHaveBeenCalled();
  });

  it('shows a mismatch message when the passwords differ', async () => {
    renderScreen();
    fill('a@b.co', 'Password1', 'Password2');
    fireEvent.press(screen.getByText('Create account'));
    expect(await screen.findByText('Passwords do not match')).toBeTruthy();
    expect(mockRegister).not.toHaveBeenCalled();
  });

  it('calls register with the email and password only', async () => {
    mockRegister.mockResolvedValue(undefined);
    renderScreen();
    fill('a@b.co', 'Password1', 'Password1');
    fireEvent.press(screen.getByText('Create account'));
    await waitFor(() => expect(mockRegister).toHaveBeenCalledTimes(1));
    expect(mockRegister).toHaveBeenCalledWith({ email: 'a@b.co', password: 'Password1' });
  });

  it('shows the server error message as it is, in an alert banner', async () => {
    mockRegister.mockRejectedValue(new Error('An account with this email already exists'));
    renderScreen();
    fill('a@b.co', 'Password1', 'Password1');
    fireEvent.press(screen.getByText('Create account'));
    expect(await screen.findByText('An account with this email already exists')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('falls back to its own copy when the rejection is not an Error', async () => {
    mockRegister.mockRejectedValue('boom');
    renderScreen();
    fill('a@b.co', 'Password1', 'Password1');
    fireEvent.press(screen.getByText('Create account'));
    expect(await screen.findByText('Registration failed. Please try again.')).toBeTruthy();
  });

  it('navigates to Login from the sign-in link and back from the arrow', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Sign in'));
    expect(navigation.navigate).toHaveBeenCalledWith('Login');
    fireEvent.press(screen.getByLabelText('Back'));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('renders in Dutch', () => {
    setLocaleForTests('nl');
    renderScreen();
    expect(screen.getByRole('header', { name: 'Maak je account aan' })).toBeTruthy();
    expect(screen.getByLabelText('Bevestig wachtwoord')).toBeTruthy();
    expect(screen.getByText('Account aanmaken')).toBeTruthy();
  });
});
