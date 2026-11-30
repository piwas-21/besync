import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-native-community/slider', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: View };
});
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../../../api/vault', () => ({
  vaultApi: { getVault: jest.fn(), updateVault: jest.fn(), deleteVault: jest.fn() },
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

import { setLocaleForTests } from '../../../i18n';
import { VaultScreen } from '../VaultScreen';

const vaultApi = jest.requireMock('../../../api/vault').vaultApi as Record<string, jest.Mock>;
const stored = {
  id: 'v1',
  userId: 'u1',
  dealbreakers: { physical: { minAge: 25 }, lifestyle: { acceptSmokers: false } },
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z',
};

beforeEach(() => {
  mockStore.clear();
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

describe('VaultScreen', () => {
  it('renders the stored dealbreakers and the unlock moment on the first open only', async () => {
    vaultApi.getVault.mockResolvedValue(stored);
    const first = render(<VaultScreen />);
    expect(await screen.findByText('The Vault')).toBeTruthy();
    expect(screen.getByText('25')).toBeTruthy();
    expect(screen.getByText('Last updated: 11/2/2026')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Accept smokers' }).props.accessibilityState.checked).toBe(false);
    await waitFor(() => expect(screen.getByTestId('vault-unlock')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByTestId('vault-unlock')).toBeNull();
    first.unmount();

    render(<VaultScreen />);
    expect(await screen.findByText('The Vault')).toBeTruthy();
    await act(async () => undefined);
    expect(screen.queryByTestId('vault-unlock')).toBeNull();
  });

  it('saves a changed switch immutably through the API', async () => {
    vaultApi.getVault.mockResolvedValue(null);
    vaultApi.updateVault.mockResolvedValue(stored);
    render(<VaultScreen />);
    const save = await screen.findByRole('button', { name: 'Save dealbreakers' });
    expect(save.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent(screen.getByRole('switch', { name: 'Accept pet owners' }), 'valueChange', false);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save dealbreakers' }));
    });
    expect(vaultApi.updateVault).toHaveBeenCalledWith(
      expect.objectContaining({ lifestyle: expect.objectContaining({ acceptPetOwners: false, acceptSmokers: true }) })
    );
    expect(Alert.alert).toHaveBeenCalledWith('Success', 'Your Vault has been updated.');
  });

  describe('sticky save bar', () => {
    it('keeps Save outside the scroll content, says what it saves and pads the content by the bar height', async () => {
      vaultApi.getVault.mockResolvedValue(stored);
      render(<VaultScreen />);
      const bar = await screen.findByTestId('vault-save-bar');
      const save = screen.getByRole('button', { name: 'Save dealbreakers' });
      expect(within(bar).getByRole('button', { name: 'Save dealbreakers' })).toBe(save);
      expect(within(screen.getByTestId('vault-screen')).queryByRole('button', { name: 'Save dealbreakers' })).toBeNull();
      // The quiet destructive action stays in the scroll content.
      expect(within(screen.getByTestId('vault-screen')).getByRole('button', { name: 'Clear all preferences' })).toBeTruthy();
      expect(within(bar).queryByRole('button', { name: 'Clear all preferences' })).toBeNull();

      fireEvent(bar, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 96 } } });
      const content = StyleSheet.flatten(screen.getByTestId('vault-screen').props.contentContainerStyle);
      expect(content.paddingBottom).toBeGreaterThanOrEqual(96);
    });

    it('disables Save with a busy state while the save is in flight', async () => {
      vaultApi.getVault.mockResolvedValue(null);
      let finish: (v: unknown) => void = () => undefined;
      vaultApi.updateVault.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      render(<VaultScreen />);
      await screen.findByRole('button', { name: 'Save dealbreakers' });
      fireEvent(screen.getByRole('switch', { name: 'Accept drinkers' }), 'valueChange', false);
      expect(screen.getByRole('button', { name: 'Save dealbreakers' }).props.accessibilityState).toMatchObject({ disabled: false });
      await act(async () => {
        fireEvent.press(screen.getByRole('button', { name: 'Save dealbreakers' }));
      });
      expect(screen.getByRole('button', { name: 'Save dealbreakers' }).props.accessibilityState).toMatchObject({ disabled: true, busy: true });
      await act(async () => {
        finish(stored);
      });
      expect(screen.getByRole('button', { name: 'Save dealbreakers' }).props.accessibilityState).toMatchObject({ disabled: true, busy: false });
    });
  });

  describe('Dutch', () => {
    beforeEach(() => setLocaleForTests('nl'));
    afterEach(() => setLocaleForTests(null));

    it('renders the screen, the unlock moment and the alerts in Dutch', async () => {
      vaultApi.getVault.mockResolvedValue(stored);
      vaultApi.updateVault.mockResolvedValue(stored);
      render(<VaultScreen />);
      expect(await screen.findByText('De Vault')).toBeTruthy();
      expect(screen.getByText('Leeftijdsbereik')).toBeTruthy();
      expect(screen.getByText('Je Vault is open')).toBeTruthy();
      expect(screen.getByRole('switch', { name: 'Rokers accepteren' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Alle voorkeuren wissen' })).toBeTruthy();
      expect(screen.queryByText('The Vault')).toBeNull();
      fireEvent(screen.getByRole('switch', { name: 'Drinkers accepteren' }), 'valueChange', false);
      await act(async () => {
        fireEvent.press(screen.getByRole('button', { name: 'Dealbreakers opslaan' }));
      });
      expect(Alert.alert).toHaveBeenCalledWith('Gelukt', 'Je Vault is bijgewerkt.');
    });

    it('shows the translated loading text', () => {
      vaultApi.getVault.mockReturnValue(new Promise(() => undefined));
      render(<VaultScreen />);
      expect(screen.getByText('Je Vault laden...')).toBeTruthy();
    });
  });
});
