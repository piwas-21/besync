import React from 'react';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { withTiming } from 'react-native-reanimated';
import { createTheme } from '../../../design';
import { ThemeContext } from '../../../design/ThemeContext';
import { unlockSeenKey, useVaultUnlock } from '../useVaultUnlock';
import { VaultUnlock } from '../VaultUnlock';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, withTiming: jest.fn(actual.withTiming) };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

const mockStore = new Map<string, string>();
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
    deleteItem: jest.fn(async () => undefined),
  },
}));

const withTheme = (reduceMotion: boolean, ui: React.ReactElement) => (
  <ThemeContext.Provider value={createTheme('light', reduceMotion)}>{ui}</ThemeContext.Provider>
);

beforeEach(() => {
  mockStore.clear();
  (withTiming as jest.Mock).mockClear();
});

describe('VaultUnlock', () => {
  it('plays the sync pulse once when shown', () => {
    const onDone = jest.fn();
    const { rerender } = render(withTheme(false, <VaultUnlock visible onDone={onDone} />));
    expect(screen.getByText('Your Vault is open')).toBeTruthy();
    const calls = (withTiming as jest.Mock).mock.calls.length;
    expect(calls).toBeGreaterThan(0);
    rerender(withTheme(false, <VaultUnlock visible onDone={onDone} />));
    expect((withTiming as jest.Mock).mock.calls.length).toBe(calls);
    fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    expect(onDone).toHaveBeenCalled();
  });

  it('stays still under Reduce Motion', () => {
    render(withTheme(true, <VaultUnlock visible onDone={jest.fn()} />));
    expect(screen.getByText('Your Vault is open')).toBeTruthy();
    expect(withTiming).not.toHaveBeenCalled();
  });

  it('renders nothing when not shown', () => {
    render(withTheme(false, <VaultUnlock visible={false} onDone={jest.fn()} />));
    expect(screen.queryByTestId('vault-unlock')).toBeNull();
  });
});

describe('useVaultUnlock', () => {
  it('shows the moment on the first open only, per account', async () => {
    const first = renderHook(() => useVaultUnlock('user-1'));
    await waitFor(() => expect(first.result.current.show).toBe(true));
    expect(mockStore.has(unlockSeenKey('user-1'))).toBe(true);
    first.unmount();

    const second = renderHook(() => useVaultUnlock('user-1'));
    await waitFor(() => expect(jest.requireMock('../../../utils/storage').storage.getItem).toHaveBeenCalledTimes(2));
    expect(second.result.current.show).toBe(false);
    second.unmount();

    const other = renderHook(() => useVaultUnlock('user-2'));
    await waitFor(() => expect(other.result.current.show).toBe(true));
  });

  it('does nothing without a user and builds a SecureStore-safe key', () => {
    const { result } = renderHook(() => useVaultUnlock(undefined));
    expect(result.current.show).toBe(false);
    expect(unlockSeenKey('a b/c')).toBe('besync.vault.unlockSeen.a_b_c');
  });
});
