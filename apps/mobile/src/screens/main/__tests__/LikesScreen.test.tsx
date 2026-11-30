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
const mockGetNext = jest.fn();
const mockDismiss = jest.fn();
const mockGetProfile = jest.fn();
const mockGetMyProfile = jest.fn();
jest.mock('../../../api/likes', () => ({
  likesApi: {
    getSummary: (...a: unknown[]) => mockGetSummary(...a),
    getReceived: (...a: unknown[]) => mockGetReceived(...a),
    dismiss: (...a: unknown[]) => mockDismiss(...a),
    likeBack: (...a: unknown[]) => mockLike(...a),
    getNext: (...a: unknown[]) => mockGetNext(...a),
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
    mockLike.mockImplementation(async (likeId: string) => {
      live = live.filter((l) => l.id !== likeId);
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
    expect(mockLike).toHaveBeenCalledWith('l1');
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
    expect(screen.queryByText('Noor, 31')).toBeNull();
    expect(screen.getByText('Sam, 31')).toBeTruthy();
    expect(screen.getByTestId('badge-probe')).toHaveTextContent('1');
  });

  it('falls back to the one-at-a-time view when the list answers 403 PREMIUM_REQUIRED', async () => {
    mockGetReceived.mockRejectedValue(apiError(403, { code: 'PREMIUM_REQUIRED' }));
    mockGetNext.mockResolvedValue({ like: LIKES[0], count: 2 });
    await renderScreen();
    expect(screen.getByText('2 people liked you')).toBeTruthy();
    expect(screen.getByTestId('like-focus')).toBeTruthy();
  });

  it('keeps the full list for Premium: no one-at-a-time view, no stream call, no Premium link, no blur', async () => {
    await renderScreen();
    await screen.findByText('Sam, 31');
    expect(mockGetNext).not.toHaveBeenCalled();
    expect(screen.queryByTestId('like-focus')).toBeNull();
    expect(screen.queryByText('See them all at once with Premium')).toBeNull();
    expect(screen.queryByTestId('likes-counter')).toBeNull();
    expect(screen.getAllByTestId('liker-photo')).toHaveLength(2);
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

const FREE_SUMMARY = { count: 3, identityVisible: false, items: [{ target: null }, { target: null }, { target: null }] };

describe('LikesScreen without a pass: one at a time (T-221)', () => {
  /** A stateful stream: the first entry is "next"; like back and pass remove it. */
  let queue: typeof LIKES = [];
  const stream = () => ({ like: queue[0] ?? null, count: queue.length });

  beforeEach(() => {
    jest.clearAllMocks();
    setLocaleForTests('en');
    queue = [...LIKES, { ...LIKES[1]!, id: 'l3', fromUserId: 'jo', liker: liker('jo', 'Jo'), note: null }];
    mockGetSummary.mockImplementation(async () => ({ ...FREE_SUMMARY, count: queue.length }));
    mockGetNext.mockImplementation(async () => stream());
    mockGetMyProfile.mockResolvedValue(ME);
    mockDismiss.mockImplementation(async (likeId: string) => {
      queue = queue.filter((l) => l.id !== likeId);
    });
    mockLike.mockImplementation(async (likeId: string) => {
      queue = queue.filter((l) => l.id !== likeId);
      return { success: true, isMatch: true, matchId: 'm1' };
    });
  });
  afterEach(() => setLocaleForTests(null));

  it('shows the first person unblurred with the liked photo header, my photo and the comment', async () => {
    await renderScreen();
    expect(await screen.findByText('Sam, 31')).toBeTruthy();
    expect(screen.getByTestId('liker-photo')).toBeTruthy();
    expect(screen.getByTestId('liked-header')).toHaveTextContent('Liked your photo');
    expect(screen.getByTestId('liked-photo')).toBeTruthy();
    expect(screen.getByText('"That hike looks amazing"')).toBeTruthy();
    expect(screen.getByText('Verified')).toBeTruthy();
    // exactly one person at a time, and never the whole list
    expect(screen.queryByText('Noor, 31')).toBeNull();
    expect(mockGetReceived).not.toHaveBeenCalled();
    expect(mockGetProfile).not.toHaveBeenCalled();
  });

  it('shows a prompt like with the question and my answer', async () => {
    queue = [LIKES[1]!];
    await renderScreen();
    expect(await screen.findByText('Noor, 31')).toBeTruthy();
    expect(screen.getByTestId('liked-header')).toHaveTextContent('Liked your prompt');
    expect(screen.getByText('My Sunday')).toBeTruthy();
    expect(screen.getByText('Canal walks')).toBeTruthy();
    expect(screen.queryByTestId('like-comment')).toBeNull();
  });

  it('shows the counter and the one quiet Premium link in the header row', async () => {
    await renderScreen();
    await screen.findByText('Sam, 31');
    expect(screen.getByTestId('likes-counter')).toHaveTextContent('3 people liked you');
    fireEvent.press(screen.getByRole('button', { name: 'See them all at once with Premium' }));
    expect(mockNavigate).toHaveBeenCalledWith('Premium');
    expect(screen.getAllByText(/premium/i)).toHaveLength(1);
  });

  it('uses the singular for one like', async () => {
    queue = [LIKES[0]!];
    await renderScreen();
    await screen.findByText('Sam, 31');
    expect(screen.getByTestId('likes-counter')).toHaveTextContent('1 person liked you');
  });

  it('opens the profile from the photo', async () => {
    await renderScreen();
    fireEvent.press(await screen.findByRole('button', { name: "View Sam's profile" }));
    expect(mockNavigate).toHaveBeenCalledWith('PublicProfile', { userId: 'sam' });
  });

  it('"Not for me" dismisses the like, moves to the next person and counts down', async () => {
    await renderScreen();
    await screen.findByText('Sam, 31');
    expect(screen.getByTestId('badge-probe')).toHaveTextContent('3');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Not for me: Sam' }));
    });
    expect(mockDismiss).toHaveBeenCalledWith('l1');
    expect(mockLike).not.toHaveBeenCalled();
    expect(await screen.findByText('Noor, 31')).toBeTruthy();
    expect(screen.queryByText('Sam, 31')).toBeNull();
    expect(screen.getByTestId('likes-counter')).toHaveTextContent('2 people liked you');
    expect(screen.getByTestId('badge-probe')).toHaveTextContent('2');
  });

  it('a failed pass keeps the person and says so', async () => {
    mockDismiss.mockRejectedValue(apiError(500));
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Not for me: Sam' }));
    });
    expect(screen.getByText('Could not hide this person. Please try again.')).toBeTruthy();
    expect(screen.getByText('Sam, 31')).toBeTruthy();
  });

  it('Like back on a match: success haptic, toast, Chat tab, and the next person appears', async () => {
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Sam back' }));
    });
    expect(mockLike).toHaveBeenCalledWith('l1');
    expect(jest.requireMock('expo-haptics').notificationAsync).toHaveBeenCalledWith('success');
    expect(screen.getByText('You and Sam matched. Say hello in Chats.')).toBeTruthy();
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Chat' });
    expect(await screen.findByText('Noor, 31')).toBeTruthy();
  });

  it('a like back that is not a match says "Like sent." and moves on', async () => {
    mockLike.mockImplementation(async (likeId: string) => {
      queue = queue.filter((l) => l.id !== likeId);
      return { success: true, isMatch: false };
    });
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Sam back' }));
    });
    expect(screen.getByText('Like sent.')).toBeTruthy();
    expect(jest.requireMock('expo-haptics').notificationAsync).not.toHaveBeenCalled();
    expect(await screen.findByText('Noor, 31')).toBeTruthy();
  });

  it('opens the your-turn limit sheet on 409 YOUR_TURN_LIMIT and keeps the person (T-073)', async () => {
    mockLike.mockRejectedValue(apiError(409, { code: 'YOUR_TURN_LIMIT', yourTurnCount: 6, cap: 6 }));
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Sam back' }));
    });
    expect(screen.getByTestId('your-turn-limit-sheet')).toBeTruthy();
    expect(screen.getByText('6 of 6 chats are waiting for your reply')).toBeTruthy();
    expect(screen.getByText('Sam, 31')).toBeTruthy();
  });

  it('a failed like back keeps the person on screen', async () => {
    mockLike.mockRejectedValue(apiError(500));
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Sam back' }));
    });
    expect(screen.getByText('Could not send your like. Please try again.')).toBeTruthy();
    expect(screen.getByText('Sam, 31')).toBeTruthy();
  });

  it('when the like is gone (404) it says so and moves on', async () => {
    mockLike.mockImplementation(async (likeId: string) => {
      queue = queue.filter((l) => l.id !== likeId);
      throw apiError(404);
    });
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Sam back' }));
    });
    expect(screen.getByText('This person is no longer available.')).toBeTruthy();
    expect(await screen.findByText('Noor, 31')).toBeTruthy();
  });

  it('ends calmly after the last person: illustration, one sentence, one way forward, no upsell', async () => {
    queue = [LIKES[0]!];
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Not for me: Sam' }));
    });
    expect(await screen.findByText("You've seen all your likes")).toBeTruthy();
    expect(screen.getByTestId('illustration', { hidden: true })).toBeTruthy();
    expect(screen.queryByText(/premium/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Like .* back/ })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Go to Discover' }));
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Discover' });
  });

  it('the empty state (no likes at all) has no Premium text or link', async () => {
    queue = [];
    await renderScreen();
    expect(await screen.findByText('No new likes right now')).toBeTruthy();
    expect(screen.getByTestId('illustration', { hidden: true })).toBeTruthy();
    expect(screen.queryByText(/premium/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'See them all at once with Premium' })).toBeNull();
  });

  it('has no blur anywhere in the free view', async () => {
    await renderScreen();
    await screen.findByText('Sam, 31');
    expect(screen.queryByTestId(/blur/i)).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/blur/i);
  });

  it('speaks Dutch on a Dutch device', async () => {
    setLocaleForTests('nl');
    await renderScreen();
    await screen.findByText('Sam, 31');
    expect(screen.getByTestId('likes-counter')).toHaveTextContent('3 mensen vonden je leuk');
    expect(screen.getByTestId('liked-header')).toHaveTextContent('Vond je foto leuk');
    expect(screen.getByRole('button', { name: 'Zie ze allemaal tegelijk met Premium' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Niet voor mij: Sam' })).toBeTruthy();
  });

  it('offers a retry when loading fails', async () => {
    mockGetNext.mockRejectedValueOnce(apiError(500));
    await renderScreen();
    expect(await screen.findByText('Could not load your likes.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(await screen.findByText('Sam, 31')).toBeTruthy();
  });
});
