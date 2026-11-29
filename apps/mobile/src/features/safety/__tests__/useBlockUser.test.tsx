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
const onFailed = jest.fn();

function Harness() {
  const { confirmBlock, blocking } = useBlockUser();
  return (
    <>
      <Text onPress={() => confirmBlock('u1', 'Sam', onBlocked, onFailed)}>ask</Text>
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

const buttonsOf = (alert: jest.SpyInstance) =>
  alert.mock.calls[0]![2] as { text: string; style?: string; onPress?: () => Promise<void> | void }[];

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

  it('asks first, with a destructive Block and a Cancel', () => {
    renderHarness();
    fireEvent.press(screen.getByText('ask'));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]![0]).toBe('Block User');
    expect(alert.mock.calls[0]![1]).toContain('Block Sam?');
    const buttons = buttonsOf(alert);
    expect(buttons.find((b) => b.text === 'Cancel')?.style).toBe('cancel');
    expect(buttons.find((b) => b.text === 'Block')?.style).toBe('destructive');
    expect(mockBlockUser).not.toHaveBeenCalled();
  });

  it('blocks once even on a double tap, then emits the safety event and the analytics event', async () => {
    let release: () => void = () => undefined;
    mockBlockUser.mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    renderHarness();
    fireEvent.press(screen.getByText('ask'));
    const block = buttonsOf(alert).find((b) => b.text === 'Block')!;

    let first: Promise<void> | void;
    await act(async () => {
      first = block.onPress!();
      void block.onPress!();
    });
    expect(screen.getByText('blocking')).toBeTruthy();
    // A second ask while the request runs is ignored.
    fireEvent.press(screen.getByText('ask'));
    expect(alert).toHaveBeenCalledTimes(1);

    await act(async () => {
      release();
      await first;
    });
    expect(mockBlockUser).toHaveBeenCalledTimes(1);
    expect(mockBlockUser).toHaveBeenCalledWith('u1');
    expect(track).toHaveBeenCalledWith('block_submitted');
    expect(seen).toHaveBeenCalledWith('u1');
    expect(onBlocked).toHaveBeenCalledTimes(1);
    expect(onFailed).not.toHaveBeenCalled();
    expect(screen.getByText('idle')).toBeTruthy();
  });

  it('Cancel calls nothing', () => {
    renderHarness();
    fireEvent.press(screen.getByText('ask'));
    const cancel = buttonsOf(alert).find((b) => b.text === 'Cancel')!;
    expect(cancel.onPress).toBeUndefined();
    expect(mockBlockUser).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
    expect(onBlocked).not.toHaveBeenCalled();
  });

  it('shows a toast, not an Alert, when blocking fails, and allows another try', async () => {
    mockBlockUser.mockRejectedValueOnce(new Error('offline'));
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    renderHarness();
    fireEvent.press(screen.getByText('ask'));
    await act(async () => {
      await buttonsOf(alert).find((b) => b.text === 'Block')!.onPress!();
    });
    expect(alert).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Failed to block user. Please try again.')).toBeTruthy();
    expect(track).not.toHaveBeenCalled();
    expect(seen).not.toHaveBeenCalled();
    expect(onBlocked).not.toHaveBeenCalled();
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(screen.getByText('idle')).toBeTruthy();

    fireEvent.press(screen.getByText('ask'));
    expect(alert).toHaveBeenCalledTimes(2);
  });

  it('speaks Dutch on a Dutch device', () => {
    setLocaleForTests('nl');
    renderHarness();
    fireEvent.press(screen.getByText('ask'));
    expect(alert.mock.calls[0]![0]).toBe('Gebruiker blokkeren');
    expect(buttonsOf(alert).map((b) => b.text)).toEqual(['Annuleren', 'Blokkeren']);
  });
});
