import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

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
    expect(screen.getByRole('switch', { name: 'Accept smokers' }).props.value).toBe(false);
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
    const save = await screen.findByRole('button', { name: 'Save Changes' });
    expect(save.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent(screen.getByRole('switch', { name: 'Accept pet owners' }), 'valueChange', false);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save Changes' }));
    });
    expect(vaultApi.updateVault).toHaveBeenCalledWith(
      expect.objectContaining({ lifestyle: expect.objectContaining({ acceptPetOwners: false, acceptSmokers: true }) })
    );
    expect(Alert.alert).toHaveBeenCalledWith('Success', 'Your vault has been updated.');
  });
});
