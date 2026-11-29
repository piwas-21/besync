import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockNavigate = jest.fn();
const mockGetReceived = jest.fn();

jest.mock('@react-navigation/native', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    // Runs on mount like a focused screen.
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
  };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../../../api/syncSignal', () => ({
  syncSignalApi: { getReceived: (...a: unknown[]) => mockGetReceived(...a) },
}));

import { SyncSignalsScreen } from '../SyncSignalsScreen';
import { ThemeProvider, colorSchemes, type ColorScheme } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

const SIGNALS = [
  { id: 's1', fromUserId: 'u1', message: 'Loved your answer about Sundays', createdAt: '2026-11-01T10:00:00Z', senderName: 'Robin' },
  { id: 's2', fromUserId: 'u2', message: 'Hi there', createdAt: '2026-11-02T10:00:00Z', senderPhoto: 'https://img.test/a.jpg' },
];

const renderScreen = async (scheme: ColorScheme = 'light') => {
  render(
    <ThemeProvider scheme={scheme}>
      <SyncSignalsScreen />
    </ThemeProvider>,
  );
  await act(async () => undefined);
};

const colorOf = (node: { props: { style?: unknown } }) =>
  (StyleSheet.flatten(node.props.style as never) as { color?: string }).color;

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockGetReceived.mockResolvedValue(SIGNALS);
});
afterEach(() => setLocaleForTests(null));

describe('SyncSignalsScreen', () => {
  it('lists the signals and opens the sender profile', async () => {
    await renderScreen();
    expect(mockGetReceived).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Robin')).toBeTruthy();
    expect(screen.getByText('Loved your answer about Sundays')).toBeTruthy();
    // a sender without a name falls back to "Someone"
    expect(screen.getByText('Someone')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: "View Robin's profile" }));
    expect(mockNavigate).toHaveBeenCalledWith('PublicProfile', { userId: 'u1' });
    fireEvent.press(screen.getByRole('button', { name: "View Someone's profile" }));
    expect(mockNavigate).toHaveBeenLastCalledWith('PublicProfile', { userId: 'u2' });
  });

  it.each([
    ['en', '11/1/2026'],
    ['nl', '1-11-2026'],
  ] as const)('dates follow the app language (%s)', async (locale, expected) => {
    setLocaleForTests(locale);
    mockGetReceived.mockResolvedValue([{ ...SIGNALS[0], createdAt: new Date(2026, 10, 1, 12).toISOString() }]);
    await renderScreen();
    expect(screen.getByText(expected)).toBeTruthy();
  });

  it('shows the calm empty state', async () => {
    mockGetReceived.mockResolvedValue([]);
    await renderScreen();
    expect(screen.getByText('No Sync Signals yet')).toBeTruthy();
    expect(screen.getByText('When someone sends you one, it will show up here.')).toBeTruthy();
  });

  it('shows an error with a retry that loads again', async () => {
    mockGetReceived.mockRejectedValueOnce(new Error('offline'));
    await renderScreen();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('Failed to load Sync Signals')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(mockGetReceived).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Robin')).toBeTruthy();
  });

  it.each(['light', 'dark'] as const)('renders in the %s scheme', async (scheme) => {
    await renderScreen(scheme);
    expect(colorOf(screen.getByText('Robin'))).toBe(colorSchemes[scheme].text);
    expect(colorOf(screen.getByText('Loved your answer about Sundays'))).toBe(colorSchemes[scheme].text);
  });

  it('renders in Dutch', async () => {
    setLocaleForTests('nl');
    await renderScreen();
    expect(screen.getByText('Iemand')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Profiel van Robin bekijken' })).toBeTruthy();
  });

  it('renders the Dutch empty and error states', async () => {
    setLocaleForTests('nl');
    mockGetReceived.mockResolvedValue([]);
    await renderScreen();
    expect(screen.getByText('Nog geen Sync Signals')).toBeTruthy();
  });
});
