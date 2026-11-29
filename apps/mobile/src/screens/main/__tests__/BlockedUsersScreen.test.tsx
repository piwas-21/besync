import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockListBlocks = jest.fn();
const mockUnblock = jest.fn();
const mockMarkUnblocked = jest.fn();

jest.mock('@react-navigation/native', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  return {
    // Runs on mount like a focused screen.
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../api/safety', () => ({
  safetyApi: {
    listBlocks: (...a: unknown[]) => mockListBlocks(...a),
    unblockUser: (...a: unknown[]) => mockUnblock(...a),
  },
  getSafetyErrorMessage: (_e: unknown, fallback: string) => fallback,
}));
jest.mock('../../../services/safetyEvents', () => ({
  markUserUnblocked: (...a: unknown[]) => mockMarkUnblocked(...a),
}));

import { ToastProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import { BlockedUsersScreen } from '../BlockedUsersScreen';

const renderScreen = () =>
  render(
    <ToastProvider>
      <BlockedUsersScreen />
    </ToastProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockListBlocks.mockResolvedValue([
    { blockedUserId: 'u1', displayName: 'Alex' },
    { blockedUserId: 'u2', displayName: null },
  ]);
  mockUnblock.mockResolvedValue({});
});

afterEach(() => setLocaleForTests(null));

describe('BlockedUsersScreen', () => {
  it('lists the people you blocked, with a fallback name', async () => {
    renderScreen();
    expect(await screen.findByText('Alex')).toBeTruthy();
    expect(screen.getByText('Blocked user')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unblock Alex' })).toBeTruthy();
  });

  it('shows an empty state when nobody is blocked', async () => {
    mockListBlocks.mockResolvedValue([]);
    renderScreen();
    expect(await screen.findByText('No blocked users')).toBeTruthy();
  });

  it('shows a retry when loading fails', async () => {
    mockListBlocks.mockRejectedValueOnce(new Error('offline'));
    renderScreen();
    expect(await screen.findByText('Failed to load blocked users')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try Again' }));
    });
    expect(await screen.findByText('Alex')).toBeTruthy();
  });

  it('confirms with an Alert, then unblocks and drops the row', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    renderScreen();
    fireEvent.press(await screen.findByRole('button', { name: 'Unblock Alex' }));
    expect(alert).toHaveBeenCalledWith('Unblock', expect.stringContaining('Alex'), expect.any(Array));
    await act(async () => {
      await alert.mock.calls[0]![2]!.find((b) => b.text === 'Unblock')!.onPress!();
    });
    expect(mockUnblock).toHaveBeenCalledWith('u1');
    expect(mockMarkUnblocked).toHaveBeenCalledWith('u1');
    expect(screen.queryByText('Alex')).toBeNull();
  });

  it('shows a toast, not an Alert, when unblocking fails, and keeps the row', async () => {
    mockUnblock.mockRejectedValue(new Error('offline'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    renderScreen();
    fireEvent.press(await screen.findByRole('button', { name: 'Unblock Alex' }));
    await act(async () => {
      await alert.mock.calls[0]![2]!.find((b) => b.text === 'Unblock')!.onPress!();
    });
    // The confirm was the only Alert.
    expect(alert).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Failed to unblock. Please try again.')).toBeTruthy();
    expect(screen.getByText('Alex')).toBeTruthy();
    expect(mockMarkUnblocked).not.toHaveBeenCalled();
  });
});
