import React from 'react';
import { Text as RNText } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));
// FlashList v2 needs native layout; in jest a FlatList renders the same rows.
jest.mock('@shopify/flash-list', () => {
  const { FlatList } = jest.requireActual('react-native');
  return { FlashList: FlatList };
});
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
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
  };
});
const mockGetSummary = jest.fn();
const mockGetReceived = jest.fn();
const mockLike = jest.fn();
const mockPass = jest.fn();
const mockDismiss = jest.fn();
const mockGetProfile = jest.fn();
const mockGetMyProfile = jest.fn();
jest.mock('../../../api/likes', () => ({
  likesApi: {
    getSummary: (...a: unknown[]) => mockGetSummary(...a),
    getReceived: (...a: unknown[]) => mockGetReceived(...a),
    dismiss: (...a: unknown[]) => mockDismiss(...a),
  },
}));
jest.mock('../../../api/discover', () => ({
  discoveryApi: {
    like: (...a: unknown[]) => mockLike(...a),
    pass: (...a: unknown[]) => mockPass(...a),
  },
}));
jest.mock('../../../api/profile', () => ({
  profileApi: {
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
  },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));

import { LikesScreen } from '../LikesScreen';
import { useLikesCount } from '../../../features/likes/useLikesCount';
import { ThemeProvider, ToastProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const liker = (id: string, name: string) => ({
  id,
  displayName: name,
  age: 31,
  photoUrl: `https://cdn/${id}.jpg`,
  verified: true,
});
const LIKES = [
  {
    id: 'l1',
    fromUserId: 'sam',
    createdAt: '2026-11-28T10:00:00.000Z',
    expiresAt: '2026-12-01T10:00:00.000Z',
    target: { type: 'photo', id: 'my-photo-2' },
    note: 'That hike looks amazing',
    liker: liker('sam', 'Sam'),
  },
  {
    id: 'l2',
    fromUserId: 'noor',
    createdAt: '2026-11-28T09:00:00.000Z',
    expiresAt: '2026-12-01T09:00:00.000Z',
    target: { type: 'prompt', id: 'my-pp-1' },
    note: null,
    liker: liker('noor', 'Noor'),
  },
];
const PREMIUM_SUMMARY = {
  count: 2,
  identityVisible: true,
  items: [{ target: { type: 'photo', id: 'my-photo-2' } }, { target: { type: 'prompt', id: 'my-pp-1' } }],
};
const FREE_SUMMARY = {
  count: 3,
  identityVisible: false,
  items: [
    { target: { type: 'photo', id: 'my-photo-2' } },
    { target: { type: 'prompt', id: 'my-pp-1' } },
    { target: null },
  ],
};
const ME = {
  id: 'me',
  photos: [{ id: 'my-photo-2', url: 'https://cdn/me-2.jpg', isPrimary: false }],
  prompts: [
    { id: 'my-pp-1', promptId: 'x', answer: 'Canal walks', order: 0, prompt: { id: 'x', text: 'My Sunday', category: 'c' } },
  ],
};
const apiError = (status: number, data: object = {}) => ({ response: { status, data } });

/** Stands in for the tab badge: shows the count the tab bar would show. */
function BadgeProbe() {
  const { count } = useLikesCount();
  return <RNText testID="badge-probe">{String(count)}</RNText>;
}

const renderScreen = async () => {
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <ToastProvider>
          <BadgeProbe />
          <LikesScreen />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  await act(async () => undefined);
};

let live: typeof LIKES = [];

describe('LikesScreen with a pass', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setLocaleForTests('en');
    // Stateful server: the count only drops when a like was really dismissed or liked back.
    live = [...LIKES];
    mockGetSummary.mockImplementation(async () => ({ ...PREMIUM_SUMMARY, count: live.length }));
    mockGetReceived.mockImplementation(async () => live);
    mockDismiss.mockImplementation(async (likeId: string) => {
      live = live.filter((l) => l.id !== likeId);
    });
    mockLike.mockImplementation(async (userId: string) => {
      live = live.filter((l) => l.fromUserId !== userId);
      return { success: true, isMatch: true, matchId: 'm1' };
    });
    mockGetMyProfile.mockResolvedValue(ME);
  });
  afterEach(() => setLocaleForTests(null));

  it('lists each person from the payload: name, age, photo, what they liked and their note, with no profile calls', async () => {
    await renderScreen();
    expect(await screen.findByText('Sam, 31')).toBeTruthy();
    expect(screen.getByText('Noor, 31')).toBeTruthy();
    expect(screen.getAllByTestId('liker-photo')).toHaveLength(2);
    expect(screen.getByText('Liked your photo')).toBeTruthy();
    expect(screen.getByText('Liked your answer to "My Sunday"')).toBeTruthy();
    expect(screen.getByText('"That hike looks amazing"')).toBeTruthy();
    expect(mockGetProfile).not.toHaveBeenCalled();
    expect(screen.queryByText('A pass shows who liked you.')).toBeNull();
  });

  it('opens the public profile of a liker', async () => {
    await renderScreen();
    fireEvent.press(await screen.findByRole('button', { name: "View Sam's profile" }));
    expect(mockNavigate).toHaveBeenCalledWith('PublicProfile', { userId: 'sam' });
  });

  it('Like back on a match shows a toast, goes to the Chat tab and refreshes the badge count', async () => {
    await renderScreen();
    await screen.findByText('Sam, 31');
    expect(screen.getByTestId('badge-probe')).toHaveTextContent('2');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Sam back' }));
    });
    expect(mockLike).toHaveBeenCalledWith('sam');
    expect(screen.getByText('You and Sam matched. Say hello in Chats.')).toBeTruthy();
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Chat' });
    expect(jest.requireMock('expo-haptics').notificationAsync).toHaveBeenCalledWith('success');
    expect(screen.queryByText('Sam, 31')).toBeNull();
    expect(screen.getByTestId('badge-probe')).toHaveTextContent('1');
  });

  it('opens the your-turn limit sheet on 409 YOUR_TURN_LIMIT', async () => {
    mockLike.mockRejectedValue(apiError(409, { code: 'YOUR_TURN_LIMIT', yourTurnCount: 6, cap: 6 }));
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Sam back' }));
    });
    expect(screen.getByTestId('your-turn-limit-sheet')).toBeTruthy();
    expect(screen.getByText('6 of 6 chats are waiting for your reply')).toBeTruthy();
  });

  it('shows the pause notice as a toast on 409 PROFILE_PAUSED and keeps the row', async () => {
    mockLike.mockRejectedValue(apiError(409, { code: 'PROFILE_PAUSED' }));
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Sam back' }));
    });
    expect(screen.getByText('Your profile is paused. Resume it in Settings to like someone.')).toBeTruthy();
    expect(screen.getByText('Sam, 31')).toBeTruthy();
  });

  it('shows the daily-likes toast on 429 DAILY_LIKES_REACHED and keeps the row (T-197)', async () => {
    mockLike.mockRejectedValue(apiError(429, { code: 'DAILY_LIKES_REACHED', dailyLimit: 10 }));
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Sam back' }));
    });
    expect(screen.getByText("You've used today's likes. They refresh tomorrow.")).toBeTruthy();
    expect(screen.queryByText('Could not send your like. Please try again.')).toBeNull();
    expect(screen.getByText('Sam, 31')).toBeTruthy();
  });

  it('says "Showing the latest 2" under a capped list (T-197)', async () => {
    mockGetSummary.mockImplementation(async () => ({ ...PREMIUM_SUMMARY, count: 140, truncated: true }));
    await renderScreen();
    await screen.findByText('Sam, 31');
    expect(screen.getByTestId('likes-truncated')).toHaveTextContent('Showing the latest 2');
  });

  it('says it in Dutch too', async () => {
    setLocaleForTests('nl');
    mockGetSummary.mockImplementation(async () => ({ ...PREMIUM_SUMMARY, count: 140, truncated: true }));
    await renderScreen();
    await screen.findByText('Sam, 31');
    expect(screen.getByTestId('likes-truncated')).toHaveTextContent('Je ziet de laatste 2');
  });

  it('shows no "latest" line when the list holds everyone', async () => {
    mockGetSummary.mockImplementation(async () => ({ ...PREMIUM_SUMMARY, truncated: false }));
    await renderScreen();
    await screen.findByText('Sam, 31');
    expect(screen.queryByTestId('likes-truncated')).toBeNull();
    expect(screen.queryByText(/Showing the latest/)).toBeNull();
  });

  it('"Not for me" dismisses the like (not a pass), removes the row and refreshes the badge count', async () => {
    await renderScreen();
    await screen.findByText('Noor, 31');
    expect(screen.getByTestId('badge-probe')).toHaveTextContent('2');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Not for me: Noor' }));
    });
    expect(mockDismiss).toHaveBeenCalledWith('l2');
    expect(mockPass).not.toHaveBeenCalled();
    expect(screen.queryByText('Noor, 31')).toBeNull();
    expect(screen.getByText('Sam, 31')).toBeTruthy();
    expect(screen.getByTestId('badge-probe')).toHaveTextContent('1');
  });

  it('falls back to the free view when the list answers 403 PREMIUM_REQUIRED', async () => {
    mockGetReceived.mockRejectedValue(apiError(403, { code: 'PREMIUM_REQUIRED' }));
    await renderScreen();
    expect(screen.getByText('2 people liked you')).toBeTruthy();
    expect(screen.getByText('A pass shows who liked you.')).toBeTruthy();
    expect(screen.queryByTestId('liker-photo')).toBeNull();
  });

  it('shows an empty state when nobody liked you yet', async () => {
    mockGetSummary.mockResolvedValue({ count: 0, identityVisible: true, items: [] });
    mockGetReceived.mockResolvedValue([]);
    await renderScreen();
    expect(screen.getByText('No new likes right now')).toBeTruthy();
    expect(screen.getByTestId('illustration', { hidden: true })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Go to Discover' }));
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Discover' });
  });
});

describe('LikesScreen without a pass', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setLocaleForTests('en');
    mockGetSummary.mockResolvedValue(FREE_SUMMARY);
    mockGetMyProfile.mockResolvedValue(ME);
  });
  afterEach(() => setLocaleForTests(null));

  it('shows the count and what was liked, never who, and does not load the list', async () => {
    await renderScreen();
    expect(screen.getByText('3 people liked you')).toBeTruthy();
    expect(screen.getByText('Liked your photo')).toBeTruthy();
    expect(screen.getByText('Liked your answer to "My Sunday"')).toBeTruthy();
    expect(screen.getByText('Liked your profile')).toBeTruthy();
    // My own photo is the thumbnail; nobody else's face or placeholder is drawn.
    expect(screen.getByTestId('likes-teaser-thumb-0')).toBeTruthy();
    expect(screen.queryByTestId('liker-photo')).toBeNull();
    expect(screen.queryByRole('button', { name: /Like .* back/ })).toBeNull();
    expect(mockGetReceived).not.toHaveBeenCalled();
    expect(mockGetProfile).not.toHaveBeenCalled();
  });

  it('says "Showing the latest 3" when the server capped the list, and not otherwise (T-197)', async () => {
    mockGetSummary.mockResolvedValue({ ...FREE_SUMMARY, count: 130, truncated: true });
    await renderScreen();
    expect(screen.getByTestId('likes-truncated')).toHaveTextContent('Showing the latest 3');
    expect(screen.getByText('130 people liked you')).toBeTruthy();
  });

  it('shows no "latest" line without the flag (older server) or when it is false', async () => {
    await renderScreen();
    expect(screen.queryByTestId('likes-truncated')).toBeNull();
  });

  it('uses the singular for one like', async () => {
    mockGetSummary.mockResolvedValue({ count: 1, identityVisible: false, items: [{ target: null }] });
    await renderScreen();
    expect(screen.getByText('1 person liked you')).toBeTruthy();
  });

  it('has one plain pass line with a link to Premium', async () => {
    await renderScreen();
    expect(screen.getByText('A pass shows who liked you.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'See passes' }));
    expect(mockNavigate).toHaveBeenCalledWith('Premium');
  });

  it('the empty state (no likes) has no Premium text or link', async () => {
    mockGetSummary.mockResolvedValue({ count: 0, identityVisible: false, items: [] });
    await renderScreen();
    expect(screen.getByText('No new likes right now')).toBeTruthy();
    expect(screen.getByTestId('illustration', { hidden: true })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Go to Discover' }));
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Discover' });
    expect(screen.queryByText(/pass/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'See passes' })).toBeNull();
    expect(screen.queryByText(/premium/i)).toBeNull();
  });

  it('speaks Dutch on a Dutch device', async () => {
    setLocaleForTests('nl');
    await renderScreen();
    expect(screen.getByText('3 mensen vonden je leuk')).toBeTruthy();
    expect(screen.getByText('Met een pas zie je wie jou leuk vindt.')).toBeTruthy();
  });

  it('offers a retry when loading fails', async () => {
    mockGetSummary.mockRejectedValue(apiError(500));
    await renderScreen();
    expect(screen.getByText('Could not load your likes.')).toBeTruthy();
    mockGetSummary.mockResolvedValue(FREE_SUMMARY);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(await screen.findByText('3 people liked you')).toBeTruthy();
  });
});
