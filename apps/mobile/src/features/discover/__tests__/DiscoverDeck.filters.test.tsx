import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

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

import {
  DiscoverDeck,
  feed,
  mockGetFeed,
  mockUndoPass,
  mockPass,
  mockGetFilterSettings,
  mockGetMyProfile,
  mockSaveFilterSettings,
  mockResetFilterSettings,
} from './deckHarness';
import { ToastProvider } from '../../../design';
import { feedProfile } from './fixtures';
import { filtersKeyFor } from '../filters/storage';


const filterButton = () => screen.getByTestId('discover-filter-button');

/** The account has these filters saved (T-217). */
const saved = (filters: Record<string, unknown>, dealbreakers: string[] = []) =>
  mockGetFilterSettings.mockResolvedValue({ filters, dealbreakers, runOut: false, updatedAt: '2026-12-01T10:00:00Z' });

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
  it('asks for the feed with the filters saved on the account on the first call', async () => {
    saved({ minAge: 30, intentions: ['CASUAL'] }, ['intentions']);
    await renderDeck();
    expect(mockGetFeed).toHaveBeenCalledTimes(1);
    expect(mockGetFeed).toHaveBeenCalledWith({ minAge: 30, intentions: ['CASUAL'], dealbreakers: ['intentions'] });
  });

  it('moves filters an older build left on the device to the account, then clears them', async () => {
    mockStore.set(filtersKeyFor('me'), JSON.stringify({ minAge: 30, intentions: ['CASUAL'] }));
    await renderDeck();
    const migrated = { minAge: 30, intentions: ['CASUAL'], dealbreakers: ['intentions'] };
    expect(mockGetFeed).toHaveBeenCalledWith(migrated);
    expect(mockSaveFilterSettings).toHaveBeenCalledWith(migrated);
    expect(mockStore.has(filtersKeyFor('me'))).toBe(false);
  });

  it('keeps the device copy when the account cannot be reached', async () => {
    mockGetFilterSettings.mockRejectedValue(new Error('offline'));
    mockStore.set(filtersKeyFor('me'), JSON.stringify({ minAge: 30 }));
    await renderDeck();
    expect(mockGetFeed).toHaveBeenCalledWith({ minAge: 30 });
    expect(mockStore.has(filtersKeyFor('me'))).toBe(true);
  });

  it('shows the active-filter count from the server answer', async () => {
    mockGetFeed.mockResolvedValue({
      ...feed(['1', '2']),
      filters: { minAge: 25, maxAge: 40, smoking: ['NEVER'], sources: { minAge: 'query', maxAge: 'query', smoking: 'query' } },
    });
    await renderDeck();
    expect(within(screen.getByTestId('discover-filter-count')).getByText('2')).toBeTruthy();
    expect(filterButton().props.accessibilityLabel).toBe('Filters, 2 active');
  });

  it('shows no count without filters, and works against a server that sends none', async () => {
    await renderDeck();
    expect(screen.queryByTestId('discover-filter-count')).toBeNull();
  });

  it('Apply refetches the feed with what the person changed, and saves it on the account', async () => {
    mockGetMyProfile.mockResolvedValue({ datingMode: 'LONG_TERM', smoking: 'SOCIALLY', prompts: [{ prompt: { id: 'q-a' } }] });
    await renderDeck();
    fireEvent.press(filterButton());
    const distanceThumb = await screen.findByTestId('filter-distance-high');
    for (let i = 0; i < 85; i += 1) {
      fireEvent(distanceThumb, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    }
    fireEvent.press(await screen.findByTestId('filter-open-smoking'));
    fireEvent.press(screen.getByTestId('filter-chip-smoking-NEVER'));
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    mockGetFeed.mockResolvedValueOnce(feed(['9']));
    fireEvent.press(screen.getByTestId('filter-apply'));

    await waitFor(() => expect(mockGetFeed).toHaveBeenCalledTimes(2));
    const sent = { maxDistanceKm: 15, smoking: ['NEVER'], dealbreakers: [] };
    expect(mockGetFeed).toHaveBeenLastCalledWith(sent);
    expect(await screen.findByLabelText('Person 9 photo 1')).toBeTruthy();
    await waitFor(() => expect(mockSaveFilterSettings).toHaveBeenCalledWith(sent));
  });

  it('Reset asks first, then drops the filters, refetches without params and clears the account', async () => {
    saved({ minAge: 30 });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderDeck();
    fireEvent.press(filterButton());
    fireEvent.press(await screen.findByTestId('filter-reset'));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(mockResetFilterSettings).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    const confirm = buttons.find((b) => b.style === 'destructive');
    await act(async () => {
      confirm?.onPress?.();
    });

    await waitFor(() => expect(mockGetFeed).toHaveBeenCalledTimes(2));
    expect(mockGetFeed).toHaveBeenLastCalledWith({});
    await waitFor(() => expect(mockResetFilterSettings).toHaveBeenCalledTimes(1));
    alert.mockRestore();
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

  it('offers "Adjust filters" beside "Try again" when the feed fails with filters on', async () => {
    saved({ maxDistanceKm: 5 });
    mockGetFeed.mockRejectedValue(new Error('offline'));
    render(
      <ToastProvider>
        <DiscoverDeck />
      </ToastProvider>,
    );
    expect(await screen.findByText("Couldn't load people")).toBeTruthy();
    fireEvent.press(await screen.findByRole('button', { name: 'Adjust filters' }));
    expect(await screen.findByTestId('discover-filter-sheet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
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
    saved({ minAge: 30 });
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
