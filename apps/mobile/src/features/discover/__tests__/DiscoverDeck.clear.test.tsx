import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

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
  // Reset asks first: confirm it at once
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
    buttons?.find((b) => b.style === 'destructive')?.onPress?.();
  });
});

afterEach(() => jest.restoreAllMocks());

describe('DiscoverDeck clearing a filter (T-222: no Vault underneath any more)', () => {
  it('drops the override at once: no ANY, no Vault call', async () => {
    await withOwnSmokingFilter();
    await clearSmokingAndApply();
    await waitFor(() => expect(mockGetFeed).toHaveBeenCalledTimes(2));
    expect(mockGetFeed).toHaveBeenLastCalledWith({});
    await waitFor(() => expect(mockSaveFilterSettings).toHaveBeenLastCalledWith({}));
  });

  it('Reset clears the saved filters on the account and leaves the deck unfiltered', async () => {
    await withOwnSmokingFilter();
    fireEvent.press(screen.getByTestId('discover-filter-button'));
    fireEvent.press(await screen.findByTestId('filter-reset'));
    await waitFor(() => expect(mockResetFilterSettings).toHaveBeenCalledTimes(1));
    expect(mockGetFeed).toHaveBeenLastCalledWith({});
  });
});
