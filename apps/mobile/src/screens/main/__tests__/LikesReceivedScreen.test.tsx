import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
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
const mockGetReceivedLikes = jest.fn();
const mockLike = jest.fn();
const mockPass = jest.fn();
const mockGetProfile = jest.fn();
const mockGetMyProfile = jest.fn();
jest.mock('../../../api/discover', () => ({
  discoveryApi: {
    getReceivedLikes: (...a: unknown[]) => mockGetReceivedLikes(...a),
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

import { LikesReceivedScreen } from '../LikesReceivedScreen';
import { ThemeProvider, ToastProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const LIKES = [
  {
    id: 'l1',
    fromUserId: 'sam',
    createdAt: '2026-11-28T10:00:00.000Z',
    expiresAt: '2026-12-01T10:00:00.000Z',
    target: { type: 'photo', id: 'my-photo-2' },
    note: 'That hike looks amazing',
  },
  {
    id: 'l2',
    fromUserId: 'noor',
    createdAt: '2026-11-28T09:00:00.000Z',
    expiresAt: '2026-12-01T09:00:00.000Z',
    target: { type: 'prompt', id: 'my-pp-1' },
    note: null,
  },
];
const person = (id: string, name: string) => ({
  id,
  displayName: name,
  age: 31,
  gender: null,
  bio: null,
  datingMode: 'LONG_TERM',
  photos: [{ id: `${id}-p`, url: `https://cdn/${id}.jpg`, isPrimary: true, order: 0 }],
  prompts: [],
  karmaScore: 0,
  badges: [],
});
const ME = {
  id: 'me',
  photos: [{ id: 'my-photo-2', url: 'https://cdn/me-2.jpg', isPrimary: false }],
  prompts: [{ id: 'my-pp-1', promptId: 'x', answer: 'Canal walks', order: 0, prompt: { id: 'x', text: 'My Sunday', category: 'c' } }],
};
const apiError = (status: number, data: object = {}) => ({ response: { status, data } });

const renderScreen = async () => {
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <ToastProvider>
          <LikesReceivedScreen />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  await act(async () => undefined);
};

describe('LikesReceivedScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setLocaleForTests('en');
    mockGetReceivedLikes.mockResolvedValue(LIKES);
    mockGetMyProfile.mockResolvedValue(ME);
    mockGetProfile.mockImplementation(async (id: string) => person(id, id === 'sam' ? 'Sam' : 'Noor'));
  });
  afterEach(() => setLocaleForTests(null));

  it('lists each person with name, photo, what they liked and their note', async () => {
    await renderScreen();
    expect(await screen.findByText('Sam, 31')).toBeTruthy();
    expect(screen.getByText('Noor, 31')).toBeTruthy();
    expect(screen.getAllByTestId('liker-photo')).toHaveLength(2);
    expect(screen.getByText('Liked your photo')).toBeTruthy();
    expect(screen.getByText('Liked your answer to "My Sunday"')).toBeTruthy();
    expect(screen.getByText('"That hike looks amazing"')).toBeTruthy();
    expect(mockGetProfile).toHaveBeenCalledWith('sam');
  });

  it('Like back on a match shows a toast and goes to the Chat tab', async () => {
    mockLike.mockResolvedValue({ success: true, isMatch: true, matchId: 'm1' });
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Sam back' }));
    });
    expect(mockLike).toHaveBeenCalledWith('sam');
    expect(screen.getByText('You and Sam matched. Say hello in Chats.')).toBeTruthy();
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Chat' });
    expect(screen.queryByText('Sam, 31')).toBeNull();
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

  it('shows the pause notice as a toast on 409 PROFILE_PAUSED', async () => {
    mockLike.mockRejectedValue(apiError(409, { code: 'PROFILE_PAUSED' }));
    await renderScreen();
    await screen.findByText('Sam, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Sam back' }));
    });
    expect(screen.getByText('Your profile is paused. Resume it in Settings to like someone.')).toBeTruthy();
    expect(screen.getByText('Sam, 31')).toBeTruthy();
  });

  it('"Not for me" passes and removes the row', async () => {
    mockPass.mockResolvedValue({ success: true });
    await renderScreen();
    await screen.findByText('Noor, 31');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Not for me: Noor' }));
    });
    expect(mockPass).toHaveBeenCalledWith('noor');
    expect(screen.queryByText('Noor, 31')).toBeNull();
    expect(screen.getByText('Sam, 31')).toBeTruthy();
  });

  it('drops a person whose profile is gone (404)', async () => {
    mockGetProfile.mockImplementation(async (id: string) => {
      if (id === 'noor') throw apiError(404);
      return person(id, 'Sam');
    });
    await renderScreen();
    await screen.findByText('Sam, 31');
    await waitFor(() => expect(screen.queryByTestId('like-row-l2')).toBeNull());
  });

  it('without a pass: the locked view, no count, no faces, and a way to the passes', async () => {
    mockGetReceivedLikes.mockRejectedValue(apiError(403, { code: 'PREMIUM_REQUIRED' }));
    await renderScreen();
    expect(screen.getByTestId('likes-locked')).toBeTruthy();
    expect(screen.getByText('See who liked you with a pass')).toBeTruthy();
    expect(screen.queryByTestId('liker-photo')).toBeNull();
    expect(screen.queryByText(/\d+ (people|person)/)).toBeNull();
    expect(mockGetProfile).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'See passes' }));
    expect(mockNavigate).toHaveBeenCalledWith('Premium');
  });

  it('shows an empty state when nobody liked you yet', async () => {
    mockGetReceivedLikes.mockResolvedValue([]);
    await renderScreen();
    expect(screen.getByText('No new likes right now')).toBeTruthy();
  });

  it('offers a retry when loading fails', async () => {
    mockGetReceivedLikes.mockRejectedValueOnce(apiError(500));
    await renderScreen();
    expect(screen.getByText('Could not load your likes.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(await screen.findByText('Sam, 31')).toBeTruthy();
  });
});
