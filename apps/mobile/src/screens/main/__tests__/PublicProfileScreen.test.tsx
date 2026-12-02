import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

const mockGoBack = jest.fn();
const mockGetProfile = jest.fn();
const mockGetMyProfile = jest.fn();
const mockBlockUser = jest.fn();
const mockReportUser = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack, navigate: jest.fn() }),
  useRoute: () => ({ params: { userId: 'u1' } }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  // Sheet reads the context directly (no provider means no inset).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SafeAreaInsetsContext: require('react').createContext(null),
}));
jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { Image: (props: object) => <View {...props} /> };
});
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
jest.mock('../../../api/profile', () => ({
  profileApi: {
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
  },
}));
jest.mock('../../../api/safety', () => ({
  safetyApi: {
    blockUser: (...a: unknown[]) => mockBlockUser(...a),
    reportUser: (...a: unknown[]) => mockReportUser(...a),
  },
  getSafetyErrorMessage: (_e: unknown, fallback: string) => fallback,
  REPORT_DESCRIPTION_MAX: 1000,
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));

import { PublicProfileScreen } from '../PublicProfileScreen';
import { resetSafetyEvents, subscribeUserBlocked } from '../../../services/safetyEvents';
import { prompt, publicProfile } from '../../../features/discover/__tests__/fixtures';

/** The safety sheet (report, block; no Hide here, there is no deck). */
const inSheet = () => within(screen.getByTestId('safety-sheet'));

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
    // The intention is on the hero badge; the "You two" card does not say it again.
    expect(screen.getByLabelText('Looking for: Long-term relationship')).toBeTruthy();
    expect(screen.queryByText("You're both looking for: Long-term relationship")).toBeNull();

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

  it('has no Hide row, only Report and Block', async () => {
    render(<PublicProfileScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'Report or block' }));
    expect(inSheet().queryByRole('button', { name: 'Hide Person u1' })).toBeNull();
    expect(inSheet().getByRole('button', { name: 'Report Person u1' })).toBeTruthy();
    expect(inSheet().getByRole('button', { name: 'Block Person u1' })).toBeTruthy();
  });

  it('blocks from the overflow after the in-sheet confirm, emits the safety event and goes back', async () => {
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    mockBlockUser.mockResolvedValue({});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    render(<PublicProfileScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'Report or block' }));
    fireEvent.press(inSheet().getByRole('button', { name: 'Block Person u1' }));
    expect(mockBlockUser).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.press(inSheet().getByRole('button', { name: 'Block Person u1' }));
    });
    expect(alert).not.toHaveBeenCalled();
    expect(mockBlockUser).toHaveBeenCalledWith('u1');
    expect(seen).toHaveBeenCalledWith('u1');
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('opens the same menu from the quiet row at the end of the profile', async () => {
    render(<PublicProfileScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'Report or block Person u1' }));
    expect(inSheet().getByRole('button', { name: 'Report Person u1' })).toBeTruthy();
    expect(mockBlockUser).not.toHaveBeenCalled();
  });

  it('reports through the sheet, then goes back when the done step is dismissed', async () => {
    mockReportUser.mockResolvedValue({});
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    render(<PublicProfileScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'Report or block' }));
    fireEvent.press(inSheet().getByRole('button', { name: 'Report Person u1' }));
    fireEvent.press(inSheet().getByRole('radio', { name: 'Harassment' }));
    await act(async () => {
      fireEvent.press(inSheet().getByRole('button', { name: 'Send report' }));
    });
    expect(mockReportUser).toHaveBeenCalledWith({
      reportedUserId: 'u1',
      reason: 'HARASSMENT',
      description: undefined,
      conversationId: undefined,
    });
    expect(mockGoBack).not.toHaveBeenCalled();
    fireEvent.press(inSheet().getByRole('button', { name: 'Done' }));
    expect(seen).toHaveBeenCalledWith('u1');
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});
