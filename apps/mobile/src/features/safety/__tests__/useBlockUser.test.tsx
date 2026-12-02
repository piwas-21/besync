import React from 'react';
import { Alert, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockBlockUser = jest.fn();
jest.mock('../../../api/safety', () => ({
  safetyApi: { blockUser: (...a: unknown[]) => mockBlockUser(...a) },
  getSafetyErrorMessage: (_e: unknown, fallback: string) => fallback,
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));

import { ThemeProvider, ToastProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import { track } from '../../../services/analytics';
import { resetSafetyEvents, subscribeUserBlocked } from '../../../services/safetyEvents';
import { useBlockUser } from '../useBlockUser';

const onBlocked = jest.fn();

function Harness() {
  const { blockUser, blocking } = useBlockUser();
  return (
    <>
      <Text onPress={() => void blockUser('u1', onBlocked)}>block</Text>
      <Text>{blocking ? 'blocking' : 'idle'}</Text>
    </>
  );
}

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const renderHarness = () =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <ToastProvider>
          <Harness />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );

describe('useBlockUser', () => {
  let alert: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    resetSafetyEvents();
    setLocaleForTests('en');
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });
  afterEach(() => {
    alert.mockRestore();
    setLocaleForTests(null);
  });

  it('blocks right away without a native Alert (the confirm is the sheet step)', async () => {
    mockBlockUser.mockResolvedValue(undefined);
    renderHarness();
    await act(async () => {
      fireEvent.press(screen.getByText('block'));
    });
    expect(alert).not.toHaveBeenCalled();
    expect(mockBlockUser).toHaveBeenCalledTimes(1);
    expect(mockBlockUser).toHaveBeenCalledWith('u1');
  });

  it('blocks once even on a double tap, then emits the safety event and the analytics event', async () => {
    let release: () => void = () => undefined;
    mockBlockUser.mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    renderHarness();
    await act(async () => {
      fireEvent.press(screen.getByText('block'));
      fireEvent.press(screen.getByText('block'));
    });
    expect(screen.getByText('blocking')).toBeTruthy();

    await act(async () => {
      release();
    });
    expect(mockBlockUser).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('block_submitted');
    expect(seen).toHaveBeenCalledWith('u1');
    expect(onBlocked).toHaveBeenCalledTimes(1);
    expect(screen.getByText('idle')).toBeTruthy();
  });

  it('shows a toast, not an Alert, when blocking fails, and allows another try', async () => {
    mockBlockUser.mockRejectedValueOnce(new Error('offline'));
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    renderHarness();
    await act(async () => {
      fireEvent.press(screen.getByText('block'));
    });
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByText('Failed to block user. Please try again.')).toBeTruthy();
    expect(track).not.toHaveBeenCalled();
    expect(seen).not.toHaveBeenCalled();
    expect(onBlocked).not.toHaveBeenCalled();
    expect(screen.getByText('idle')).toBeTruthy();

    mockBlockUser.mockResolvedValueOnce(undefined);
    await act(async () => {
      fireEvent.press(screen.getByText('block'));
    });
    expect(mockBlockUser).toHaveBeenCalledTimes(2);
    expect(onBlocked).toHaveBeenCalledTimes(1);
  });
});
