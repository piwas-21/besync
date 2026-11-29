import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockGoBack = jest.fn();
const mockGetProfile = jest.fn();
const mockGetMyProfile = jest.fn();
const mockBlockUser = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack, navigate: jest.fn() }),
  useRoute: () => ({ params: { userId: 'u1' } }),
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
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));

import { PublicProfileScreen } from '../PublicProfileScreen';
import { resetSafetyEvents, subscribeUserBlocked } from '../../../services/safetyEvents';
import { prompt, publicProfile } from '../../../features/discover/__tests__/fixtures';

beforeEach(() => {
  jest.clearAllMocks();
  resetSafetyEvents();
  mockGetMyProfile.mockResolvedValue({ datingMode: 'LONG_TERM', prompts: [{ prompt: { id: 'q-a' } }] });
  mockGetProfile.mockResolvedValue(
    publicProfile('u1', { bio: 'Hello there', prompts: [prompt('a')], gender: 'WOMAN', badges: ['verified'] }),
  );
});

describe('PublicProfileScreen', () => {
  it('shows the profile as the same story, without like or pass', async () => {
    render(<PublicProfileScreen />);
    expect(await screen.findByLabelText('Person u1 photo 1')).toBeTruthy();
    expect(screen.getByText('Hello there')).toBeTruthy();
    expect(screen.getByText('Answer a')).toBeTruthy();
    expect(screen.getByText('Verified')).toBeTruthy();
    expect(screen.getByText('Woman')).toBeTruthy();
    expect(await screen.findByText("You're both looking for: Long-term relationship")).toBeTruthy();

    expect(screen.queryByRole('button', { name: 'Not for me' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Send a Sync Signal' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Reply/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Like/ })).toBeNull();
  });

  it('shows a calm state for a profile that is no longer available', async () => {
    mockGetProfile.mockRejectedValue({ response: { status: 404 } });
    render(<PublicProfileScreen />);
    expect(await screen.findByText('This profile is no longer available')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('sets no state when it unmounts while the profile is still loading', async () => {
    let resolveLoad: (value: unknown) => void = () => undefined;
    mockGetProfile.mockReturnValue(new Promise((resolve) => (resolveLoad = resolve)));
    const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const view = render(<PublicProfileScreen />);
    view.unmount();
    await act(async () => {
      resolveLoad(publicProfile('u1'));
    });
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('offers a retry after a load error', async () => {
    mockGetProfile.mockRejectedValueOnce({ response: { status: 500 } });
    render(<PublicProfileScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Person u1 photo 1')).toBeTruthy();
  });

  it('blocks from the overflow, emits the safety event and goes back', async () => {
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    mockBlockUser.mockResolvedValue({});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    render(<PublicProfileScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'More options' }));
    expect(screen.getByRole('button', { name: 'Report Person u1' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Block Person u1' }));

    await act(async () => {
      await alert.mock.calls[0]![2]!.find((b) => b.text === 'Block')!.onPress!();
    });
    expect(mockBlockUser).toHaveBeenCalledWith('u1');
    expect(seen).toHaveBeenCalledWith('u1');
    expect(mockGoBack).toHaveBeenCalled();
  });
});
