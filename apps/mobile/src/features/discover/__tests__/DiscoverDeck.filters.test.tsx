import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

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

import { DiscoverDeck, feed, mockGetFeed, mockUndoPass, mockPass } from './deckHarness';
import { ToastProvider } from '../../../design';
import { feedProfile } from './fixtures';
import { filtersKeyFor } from '../filters/storage';


const filterButton = () => screen.getByTestId('discover-filter-button');

const renderDeck = async () => {
  render(
    <ToastProvider>
      <DiscoverDeck />
    </ToastProvider>,
  );
  await screen.findByTestId('profile-story');
};

beforeEach(() => {
  mockStore.clear();
});

describe('DiscoverDeck filters (T-118)', () => {
  it('asks for the feed with the saved overrides on the first call', async () => {
    mockStore.set(filtersKeyFor('me'), JSON.stringify({ minAge: 30, intentions: ['CASUAL'] }));
    await renderDeck();
    expect(mockGetFeed).toHaveBeenCalledTimes(1);
    expect(mockGetFeed).toHaveBeenCalledWith({ minAge: 30, intentions: ['CASUAL'] });
  });

  it('shows the active-filter count from the server answer, Vault filters included', async () => {
    mockGetFeed.mockResolvedValue({
      ...feed(['1', '2']),
      filters: { minAge: 25, maxAge: 40, smoking: ['NEVER'], sources: { minAge: 'vault', maxAge: 'vault', smoking: 'vault' } },
    });
    await renderDeck();
    expect(within(screen.getByTestId('discover-filter-count')).getByText('Filters · 2')).toBeTruthy();
    expect(filterButton().props.accessibilityLabel).toBe('Filters, 2 active');
  });

  it('shows no count without filters, and works against a server that sends none', async () => {
    await renderDeck();
    expect(screen.queryByTestId('discover-filter-count')).toBeNull();
  });

  it('Apply refetches the feed with only what the person changed, and saves it', async () => {
    await renderDeck();
    fireEvent.press(filterButton());
    const distanceThumb = await screen.findByTestId('filter-distance-high');
    for (let i = 0; i < 85; i += 1) {
      fireEvent(distanceThumb, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    }
    fireEvent.press(screen.getByTestId('filter-tab-advanced'));
    fireEvent.press(screen.getByTestId('filter-add-smoking'));
    fireEvent.press(screen.getByTestId('filter-chip-smoking-NEVER'));
    mockGetFeed.mockResolvedValueOnce(feed(['9']));
    fireEvent.press(screen.getByTestId('filter-apply'));

    await waitFor(() => expect(mockGetFeed).toHaveBeenCalledTimes(2));
    expect(mockGetFeed).toHaveBeenLastCalledWith({ maxDistanceKm: 15, smoking: ['NEVER'] });
    expect(await screen.findByLabelText('Person 9 photo 1')).toBeTruthy();
    await waitFor(() =>
      expect(JSON.parse(mockStore.get(filtersKeyFor('me')) ?? '{}')).toEqual({ maxDistanceKm: 15, smoking: ['NEVER'] }),
    );
  });

  it('Reset drops the overrides, refetches without params and clears the device', async () => {
    mockStore.set(filtersKeyFor('me'), JSON.stringify({ minAge: 30 }));
    await renderDeck();
    fireEvent.press(filterButton());
    fireEvent.press(await screen.findByTestId('filter-reset'));

    await waitFor(() => expect(mockGetFeed).toHaveBeenCalledTimes(2));
    expect(mockGetFeed).toHaveBeenLastCalledWith({});
    await waitFor(() => expect(mockStore.has(filtersKeyFor('me'))).toBe(false));
  });

  it('says so when filters leave nobody, and Adjust filters opens the sheet', async () => {
    mockGetFeed.mockResolvedValue({
      profiles: [],
      remainingPicks: 8,
      dailyLimit: 10,
      filters: { maxDistanceKm: 5, sources: { maxDistanceKm: 'query' } },
    });
    render(
      <ToastProvider>
        <DiscoverDeck />
      </ToastProvider>,
    );
    expect(await screen.findByText('No one matches your filters right now')).toBeTruthy();
    expect(screen.queryByText(/Premium/)).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Adjust filters' }));
    expect(await screen.findByTestId('discover-filter-sheet')).toBeTruthy();
  });

  it('an empty deck without filters is still "that is today\'s set"', async () => {
    mockGetFeed.mockResolvedValue({ profiles: [], remainingPicks: 8, dailyLimit: 10 });
    render(
      <ToastProvider>
        <DiscoverDeck />
      </ToastProvider>,
    );
    expect(await screen.findByText(/That's today's set/)).toBeTruthy();
    expect(screen.queryByText('No one matches your filters right now')).toBeNull();
  });

  it('keeps Undo working with filters on', async () => {
    mockStore.set(filtersKeyFor('me'), JSON.stringify({ minAge: 30 }));
    mockUndoPass.mockResolvedValue(feedProfile('1'));
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Undo last pass' }));
    });
    expect(await screen.findByLabelText('Person 1 photo 1')).toBeTruthy();
    expect(mockPass).toHaveBeenCalledWith('1');
    expect(mockGetFeed).toHaveBeenCalledTimes(1);
  });
});
