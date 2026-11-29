import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { setLocaleForTests } from '../../../i18n';
import { HelpSafetyScreen } from '../HelpSafetyScreen';

let canOpen: jest.SpyInstance;
let openUrl: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  canOpen = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
  openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  setLocaleForTests(null);
});

describe('HelpSafetyScreen', () => {
  it('shows every section as a header, and the emergency number', () => {
    render(<HelpSafetyScreen />);
    for (const title of [
      'In danger',
      'Safety tips for first dates',
      'How verification works',
      'Reports and blocks',
      'Date check-in',
      'Privacy and your data',
      'Contact support',
    ]) {
      expect(screen.getByRole('header', { name: title })).toBeTruthy();
    }
    expect(screen.getByText('In immediate danger, call 112.')).toBeTruthy();
  });

  it('has no Premium upsell', () => {
    render(<HelpSafetyScreen />);
    expect(screen.queryByText(/premium/i)).toBeNull();
  });

  it.each([
    ['Open verification', 'Verification'],
    ['Blocked users', 'BlockedUsers'],
    ['Privacy Policy', 'Privacy'],
    ['Terms of Service', 'Terms'],
    ['Open Settings', 'Settings'],
  ])('the "%s" button opens %s', (label, route) => {
    render(<HelpSafetyScreen />);
    fireEvent.press(screen.getByRole('button', { name: label }));
    expect(mockNavigate).toHaveBeenCalledWith(route);
  });

  it('opens a mailto link with an encoded subject', async () => {
    render(<HelpSafetyScreen />);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Email support' }));
    });
    expect(openUrl).toHaveBeenCalledWith('mailto:support@besync.app?subject=BeSync%20support');
    expect(screen.queryByText(/could not open your email app/)).toBeNull();
  });

  it('shows the address when no mail app can open it', async () => {
    canOpen.mockResolvedValue(false);
    render(<HelpSafetyScreen />);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Email support' }));
    });
    expect(openUrl).not.toHaveBeenCalled();
    expect(screen.getByText('We could not open your email app. Write to us at support@besync.app.')).toBeTruthy();
  });

  it('shows the address when opening is rejected', async () => {
    openUrl.mockRejectedValue(new Error('nope'));
    render(<HelpSafetyScreen />);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Email support' }));
    });
    expect(screen.getByText(/support@besync\.app/)).toBeTruthy();
  });

  it('renders in Dutch', () => {
    setLocaleForTests('nl');
    render(<HelpSafetyScreen />);
    expect(screen.getByRole('header', { name: 'Veiligheidstips voor een eerste date' })).toBeTruthy();
    expect(screen.getByText('Bel 112 bij direct gevaar.')).toBeTruthy();
  });
});
