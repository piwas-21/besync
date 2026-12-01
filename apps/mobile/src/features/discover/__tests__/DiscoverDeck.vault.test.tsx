import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('@react-native-community/slider', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: View };
});
jest.mock('../../profileDetails/useProfileOptions', () => ({
  useProfileOptions: () => jest.requireActual('../../profileDetails/bundledOptions').BUNDLED_PROFILE_OPTIONS,
}));
const mockStore = new Map<string, string>();
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
    deleteItem: jest.fn(async (key: string) => {
      mockStore.delete(key);
    }),
  },
}));
const mockGetVault = jest.fn();
jest.mock('../../../api/vault', () => ({ vaultApi: { getVault: (...a: unknown[]) => mockGetVault(...a) } }));

import { Alert } from 'react-native';
import {
  DiscoverDeck,
  feed,
  mockGetFeed,
  mockGetFilterSettings,
  mockResetFilterSettings,
  mockSaveFilterSettings,
} from './deckHarness';
import { ToastProvider } from '../../../design';

const renderDeck = async () => {
  render(
    <ToastProvider>
      <DiscoverDeck />
    </ToastProvider>,
  );
  await screen.findByTestId('profile-story');
};

/** A deck with the person's own "Non-smoker" filter in effect (source: query). */
const saveOwnSmoking = () =>
  mockGetFilterSettings.mockResolvedValue({
    filters: { smoking: ['NEVER'] },
    dealbreakers: [],
    runOut: false,
    updatedAt: '2026-12-01T10:00:00Z',
  });

const withOwnSmokingFilter = async () => {
  saveOwnSmoking();
  mockGetFeed.mockResolvedValue({
    ...feed(['1', '2']),
    filters: { smoking: ['NEVER'], sources: { smoking: 'query' } },
  });
  await renderDeck();
};

const clearSmokingAndApply = async () => {
  fireEvent.press(screen.getByTestId('discover-filter-button'));
  await screen.findByTestId('filter-row-smoking');
  fireEvent.press(screen.getByTestId('filter-clear-smoking'));
  fireEvent.press(screen.getByTestId('filter-apply'));
};

beforeEach(() => {
  mockStore.clear();
  mockGetVault.mockReset();
  // Reset asks first: confirm it at once
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
    buttons?.find((b) => b.style === 'destructive')?.onPress?.();
  });
});

afterEach(() => jest.restoreAllMocks());

describe('DiscoverDeck clearing a Vault-backed filter (T-192)', () => {
  it('sends ANY when the Vault has a smoking dealbreaker underneath', async () => {
    mockGetVault.mockResolvedValue({ dealbreakers: { lifestyle: { acceptSmokers: false } } });
    await withOwnSmokingFilter();
    await clearSmokingAndApply();
    await waitFor(() => expect(mockGetFeed).toHaveBeenLastCalledWith({ smoking: ['ANY'] }));
  });

  it('drops the override when there is no Vault', async () => {
    mockGetVault.mockResolvedValue(null);
    await withOwnSmokingFilter();
    await clearSmokingAndApply();
    await waitFor(() => expect(mockGetFeed).toHaveBeenCalledTimes(2));
    expect(mockGetFeed).toHaveBeenLastCalledWith({});
    await waitFor(() => expect(mockSaveFilterSettings).toHaveBeenLastCalledWith({}));
  });

  it('a slow older apply does not undo a Reset pressed meanwhile', async () => {
    let answer: (v: unknown) => void = () => undefined;
    mockGetVault.mockReturnValue(new Promise((r) => (answer = r)));
    await withOwnSmokingFilter();
    await clearSmokingAndApply();
    fireEvent.press(screen.getByTestId('discover-filter-button'));
    fireEvent.press(await screen.findByTestId('filter-reset'));
    await waitFor(() => expect(mockGetFeed).toHaveBeenCalledTimes(2));
    await act(async () => {
      answer({ dealbreakers: { lifestyle: { acceptSmokers: false } } });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(mockGetFeed).toHaveBeenCalledTimes(2);
    expect(mockGetFeed).toHaveBeenLastCalledWith({});
    await waitFor(() => expect(mockResetFilterSettings).toHaveBeenCalledTimes(1));
    expect(mockSaveFilterSettings).not.toHaveBeenCalled();
  });

  it('an apply that finishes after the deck unmounted saves nothing', async () => {
    let answer: (v: unknown) => void = () => undefined;
    mockGetVault.mockReturnValue(new Promise((r) => (answer = r)));
    saveOwnSmoking();
    mockGetFeed.mockResolvedValue({
      ...feed(['1', '2']),
      filters: { smoking: ['NEVER'], sources: { smoking: 'query' } },
    });
    const view = render(
      <ToastProvider>
        <DiscoverDeck />
      </ToastProvider>,
    );
    await screen.findByTestId('profile-story');
    await clearSmokingAndApply();
    view.unmount();
    await act(async () => {
      answer({ dealbreakers: { lifestyle: { acceptSmokers: false } } });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(mockSaveFilterSettings).not.toHaveBeenCalled();
  });
});
