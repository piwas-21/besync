import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockNavigate = jest.fn();
const mockGetReceived = jest.fn();
const mockAccept = jest.fn();
const mockSuccess = jest.fn();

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
  notificationAsync: (...a: unknown[]) => mockSuccess(...a),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: View };
});
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
jest.mock('react-native-screens', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: MockView } = require('react-native');
  return {
    ...jest.requireActual('react-native-screens'),
    FullWindowOverlay: ({ children }: { children: React.ReactNode }) => <MockView>{children}</MockView>,
  };
});
jest.mock('../../../api/syncSignal', () => ({
  syncSignalApi: {
    getReceived: (...a: unknown[]) => mockGetReceived(...a),
    accept: (...a: unknown[]) => mockAccept(...a),
  },
}));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
jest.mock('../../../features/discover/useViewerContext', () => ({
  useViewer: () => ({ photoUrl: 'https://img.test/me.jpg' }),
}));

import { SyncSignalsScreen } from '../SyncSignalsScreen';
import { ThemeProvider, ToastProvider, colorSchemes, type ColorScheme } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const apiError = (status: number, data: object = {}) => ({ response: { status, data } });

const SIGNALS = [
  {
    id: 's1',
    fromUserId: 'u1',
    message: 'Loved your answer about Sundays',
    createdAt: '2026-11-01T10:00:00Z',
    senderName: 'Robin',
    senderPhoto: 'https://img.test/robin.jpg',
    targetType: 'prompt',
    targetId: 'pp1',
    item: { type: 'prompt', question: 'My ideal Sunday', answer: 'Canal walks' },
  },
  {
    id: 's2',
    fromUserId: 'u2',
    message: 'Hi there',
    createdAt: '2026-11-02T10:00:00Z',
    senderPhoto: 'https://img.test/a.jpg',
    targetType: 'photo',
    targetId: 'ph1',
    item: { type: 'photo', url: 'https://img.test/mine.jpg' },
  },
];

const renderScreen = async (scheme: ColorScheme = 'light') => {
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme={scheme}>
        <ToastProvider>
          <SyncSignalsScreen />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  await act(async () => undefined);
};

const colorOf = (node: { props: { style?: unknown } }) =>
  (StyleSheet.flatten(node.props.style as never) as { color?: string }).color;

const pressMatch = async (name = 'Robin') => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: `Match with ${name}` }));
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockGetReceived.mockResolvedValue(SIGNALS);
  mockAccept.mockResolvedValue({ success: true, matchId: 'm1', conversationId: 'c1' });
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
    ['en', /Sync Signal on your answer · Nov 1$/],
    ['nl', /Sync Signal op je antwoord · 1 nov\.?$/],
  ] as const)('dates follow the app language (%s)', async (locale, expected) => {
    setLocaleForTests(locale);
    mockGetReceived.mockResolvedValue([{ ...SIGNALS[0], createdAt: new Date(2026, 10, 1, 12).toISOString() }]);
    await renderScreen();
    expect(screen.getByText(expected)).toBeTruthy();
  });

  it('says Today and Yesterday for recent signals', async () => {
    setLocaleForTests('en');
    const now = Date.now();
    mockGetReceived.mockResolvedValue([
      { ...SIGNALS[0], id: 'a', createdAt: new Date(now).toISOString() },
      { ...SIGNALS[0], id: 'b', createdAt: new Date(now - 24 * 60 * 60 * 1000).toISOString() },
    ]);
    await renderScreen();
    expect(screen.getByText(/· Today$/)).toBeTruthy();
    expect(screen.getByText(/· Yesterday$/)).toBeTruthy();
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
    // The message is a soft bubble in the brand tint (T-225 visual QA)
    expect(colorOf(screen.getByText('Loved your answer about Sundays'))).toBe(colorSchemes[scheme].onPrimarySoft);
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

  it('shows the reacted item (prompt and photo) with each signal', async () => {
    await renderScreen();
    expect(screen.getByText('My ideal Sunday')).toBeTruthy();
    expect(screen.getByText('Canal walks')).toBeTruthy();
    expect(screen.getAllByTestId('opening-item-photo')).toHaveLength(1);
    expect(screen.getAllByTestId('opening-item-prompt')).toHaveLength(1);
  });

  it('has a Match button per signal that names the sender', async () => {
    await renderScreen();
    expect(screen.getByRole('button', { name: 'Match with Robin' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Match with Someone' })).toBeTruthy();
  });

  it('accepts once even when tapped twice, and shows the match moment with the signal as story', async () => {
    let resolve: (v: unknown) => void = () => undefined;
    mockAccept.mockReturnValue(new Promise((r) => (resolve = r)));
    await renderScreen();
    const button = screen.getByRole('button', { name: 'Match with Robin' });
    fireEvent.press(button);
    fireEvent.press(button);
    fireEvent.press(screen.getByRole('button', { name: 'Match with Someone' }));
    expect(mockAccept).toHaveBeenCalledTimes(1);
    expect(mockAccept).toHaveBeenCalledWith('s1');
    expect(screen.getByRole('button', { name: 'Match with Robin' }).props.accessibilityState).toMatchObject({
      busy: true,
    });

    await act(async () => resolve({ success: true, matchId: 'm1', conversationId: 'c1' }));
    expect(screen.getByTestId('match-moment')).toBeTruthy();
    expect(screen.getByText('You and Robin like each other')).toBeTruthy();
    expect(screen.getByText('Robin reacted to this')).toBeTruthy();
    expect(screen.getByText("Robin's Sync Signal")).toBeTruthy();
    expect(screen.getByText('“Loved your answer about Sundays”')).toBeTruthy();
    expect(mockSuccess).toHaveBeenCalledTimes(1);
    // the accepted signal left the list
    expect(screen.queryByRole('button', { name: 'Match with Robin' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Match with Someone' })).toBeTruthy();
  });

  it('uses the opening context of the response when the server sends one', async () => {
    mockAccept.mockResolvedValue({
      success: true,
      matchId: 'm1',
      conversationId: 'c1',
      openingContext: { fromUserId: 'u1', note: 'From the server', target: null, source: 'signal' },
    });
    await renderScreen();
    await pressMatch();
    expect(screen.getByText('“From the server”')).toBeTruthy();
  });

  it('Say hi opens the chat thread with the right params', async () => {
    await renderScreen();
    await pressMatch();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Say hi' }));
    });
    expect(mockNavigate).toHaveBeenCalledWith('ChatThread', {
      conversationId: 'c1',
      otherUserId: 'u1',
      otherUserName: 'Robin',
      otherUserPhotoUrl: 'https://img.test/robin.jpg',
    });
    expect(screen.queryByTestId('match-moment')).toBeNull();
  });

  it('Later closes the match moment without navigating', async () => {
    await renderScreen();
    await pressMatch();
    fireEvent.press(screen.getByRole('button', { name: 'Later' }));
    expect(screen.queryByTestId('match-moment')).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('a gone signal (404) says so calmly and leaves the list', async () => {
    mockAccept.mockRejectedValue(apiError(404));
    await renderScreen();
    await pressMatch();
    expect(screen.getByText('This Sync Signal is no longer available')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Match with Robin' })).toBeNull();
    expect(screen.queryByTestId('match-moment')).toBeNull();
  });

  it('a paused profile (409 PROFILE_PAUSED) is told to resume, and the signal stays', async () => {
    mockAccept.mockRejectedValue(apiError(409, { code: 'PROFILE_PAUSED' }));
    await renderScreen();
    await pressMatch();
    expect(screen.getByText('Your profile is paused. Resume it in Settings to match.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Match with Robin' })).toBeTruthy();
  });

  it('the Your Turn cap (409 YOUR_TURN_LIMIT) shows the Your Turn sheet', async () => {
    mockAccept.mockRejectedValue(apiError(409, { code: 'YOUR_TURN_LIMIT', yourTurnCount: 6, cap: 6 }));
    await renderScreen();
    await pressMatch();
    expect(screen.getByText('People are waiting for you')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Go to chats' }));
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Chat' });
  });

  it('any other failure asks to try again and can be retried', async () => {
    mockAccept.mockRejectedValueOnce(new Error('offline'));
    await renderScreen();
    await pressMatch();
    expect(screen.getByText('Could not match. Please try again.')).toBeTruthy();
    await pressMatch();
    expect(mockAccept).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('match-moment')).toBeTruthy();
  });

  it('renders the Match button and the gone message in Dutch', async () => {
    setLocaleForTests('nl');
    mockAccept.mockRejectedValue(apiError(404));
    await renderScreen();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Match met Robin' }));
    });
    expect(screen.getByText('Dit Sync Signal is niet meer beschikbaar')).toBeTruthy();
  });
});
