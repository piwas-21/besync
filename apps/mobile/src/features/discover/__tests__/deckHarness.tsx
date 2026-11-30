// Test harness, not a test: import it first so its jest.mock calls apply to the modules loaded after it.
import React from 'react';
import { configure, render, resetToDefaults, screen } from '@testing-library/react-native';

// Cold start: the first deck render in a fresh jest worker is slow when many workers compete for the CPU,
// so every suite using this harness gets a generous findBy/waitFor window (the 30 s test limit is the jest
// `testTimeout`). Waits still end as soon as their condition holds.
beforeAll(() => configure({ asyncUtilTimeout: 10000 }));
afterAll(() => resetToDefaults());

export const mockNavigate = jest.fn();
export const mockGetFeed = jest.fn();
export const mockLike = jest.fn();
export const mockPass = jest.fn();
export const mockUndoPass = jest.fn();
export const mockUndoAvailable = jest.fn();
export const mockGetProfile = jest.fn();
export const mockGetMyProfile = jest.fn();
export const mockBlockUser = jest.fn();
export const mockSend = jest.fn();
export const mockUseSubscription = jest.fn();
export const mockPauseGet = jest.fn();
export const mockPauseSet = jest.fn();
/** The Premium freeze: the profile pause must never reach it. */
export const mockPassPause = jest.fn();
export const mockPassResume = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { Image: (props: object) => <View {...props} /> };
});
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
jest.mock('expo-av', () => ({ Audio: { Sound: { createAsync: jest.fn() } } }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../../../api/discover', () => ({
  discoveryApi: {
    getFeed: (...a: unknown[]) => mockGetFeed(...a),
    like: (...a: unknown[]) => mockLike(...a),
    pass: (...a: unknown[]) => mockPass(...a),
    undoPass: (...a: unknown[]) => mockUndoPass(...a),
    getUndoAvailability: (...a: unknown[]) => mockUndoAvailable(...a),
  },
  NOTHING_TO_UNDO: 'NOTHING_TO_UNDO',
  UNDO_UNAVAILABLE: 'UNDO_UNAVAILABLE',
}));
jest.mock('../../../api/profile', () => ({
  profileApi: {
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
  },
}));
jest.mock('../../../api/safety', () => ({
  safetyApi: { blockUser: (...a: unknown[]) => mockBlockUser(...a) },
  getSafetyErrorMessage: (_e: unknown, fallback: string) => fallback,
  REPORT_DESCRIPTION_MAX: 1000,
}));
jest.mock('../../../api/syncSignal', () => ({
  syncSignalApi: {
    getRemaining: jest.fn().mockResolvedValue({ remaining: 3, dailyLimit: 5, isPremium: false }),
    send: (...a: unknown[]) => mockSend(...a),
  },
}));
jest.mock('../../../api/profilePause', () => ({
  profilePauseApi: {
    get: (...a: unknown[]) => mockPauseGet(...a),
    set: (...a: unknown[]) => mockPauseSet(...a),
  },
}));
jest.mock('../../../api/subscription', () => ({
  subscriptionApi: {
    pause: (...a: unknown[]) => mockPassPause(...a),
    resume: (...a: unknown[]) => mockPassResume(...a),
  },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', photoVerified: true } }),
}));
jest.mock('../../../contexts/SubscriptionContext', () => ({
  useSubscription: () => mockUseSubscription(),
}));

import { DiscoverDeck as Deck } from '../DiscoverDeck';
import { ProfilePauseProvider } from '../../../contexts/ProfilePauseContext';
import { resetSafetyEvents } from '../../../services/safetyEvents';
import { feedProfile, publicProfile } from './fixtures';

/** The deck as the app mounts it: under the shared profile pause state. */
export const DiscoverDeck = () => (
  <ProfilePauseProvider enabled>
    <Deck />
  </ProfilePauseProvider>
);

export const feed = (ids: string[], remainingPicks = 8) => ({
  profiles: ids.map((id) => feedProfile(id)),
  remainingPicks,
  dailyLimit: 10,
});

export const renderDeck = async () => {
  render(<DiscoverDeck />);
  await screen.findByTestId('profile-story');
};

/** Shared by the DiscoverDeck test files: mocks (hoisted when this file loads) and default answers. */
beforeEach(() => {
  jest.clearAllMocks();
  resetSafetyEvents();
  mockGetFeed.mockResolvedValue(feed(['1', '2']));
  mockGetProfile.mockImplementation((id: string) => Promise.resolve(publicProfile(id)));
  mockGetMyProfile.mockResolvedValue({ datingMode: 'LONG_TERM', prompts: [{ prompt: { id: 'q-a' } }] });
  mockLike.mockResolvedValue({ success: true, isMatch: false });
  mockPass.mockResolvedValue({ success: true });
  mockUndoAvailable.mockResolvedValue(false);
  mockUseSubscription.mockReturnValue({ isPremium: false, status: { isFrozen: false } });
  mockPauseGet.mockResolvedValue({ paused: false, pausedAt: null });
  mockPauseSet.mockImplementation((paused: boolean) =>
    Promise.resolve({ paused, pausedAt: paused ? '2026-11-29T10:00:00.000Z' : null }),
  );
});
