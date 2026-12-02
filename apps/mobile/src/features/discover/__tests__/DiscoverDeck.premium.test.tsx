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

import {
  DiscoverDeck,
  mockCountFilters,
  mockGetFeed,
  mockGetFilterSettings,
  mockGetMyProfile,
  mockNavigate,
  mockSaveFilterSettings,
} from './deckHarness';
import { ToastProvider } from '../../../design';

const KEYS = ['height', 'lookingFor', 'education', 'exercise', 'drinking', 'smoking', 'cannabis', 'starSign', 'interests'];
const account = (premium: boolean, filters: Record<string, unknown>, dealbreakers: string[] = []) =>
  mockGetFilterSettings.mockResolvedValue({
    filters,
    dealbreakers,
    runOut: false,
    updatedAt: '2026-12-01T10:00:00Z',
    premiumKeys: KEYS,
    premium,
    paused: [],
  });
const renderDeck = async () => {
  render(
    <ToastProvider>
      <DiscoverDeck />
    </ToastProvider>,
  );
  await screen.findByTestId('profile-story');
};
const openSheet = () => fireEvent.press(screen.getByTestId('discover-filter-button'));

beforeEach(() => {
  mockStore.clear();
  mockGetMyProfile.mockResolvedValue({
    datingMode: 'LONG_TERM',
    smoking: 'NEVER',
    heightCm: 180,
    prompts: [{ prompt: { id: 'q-a' } }],
  });
});

describe('DiscoverDeck Premium filters (T-228)', () => {
  it('asks a free user for the feed without the Premium values saved on the account', async () => {
    account(false, { minAge: 30, smoking: ['NEVER'], minHeightCm: 170 }, ['smoking']);
    await renderDeck();
    expect(mockGetFeed).toHaveBeenCalledTimes(1);
    expect(mockGetFeed).toHaveBeenCalledWith({ minAge: 30, dealbreakers: [] });
  });

  it('asks a Premium user for the feed with everything', async () => {
    account(true, { minAge: 30, smoking: ['NEVER'] }, ['smoking']);
    await renderDeck();
    expect(mockGetFeed).toHaveBeenCalledWith({ minAge: 30, smoking: ['NEVER'], dealbreakers: ['smoking'] });
  });

  it('re-reads who has Premium each time the sheet opens', async () => {
    account(false, {});
    await renderDeck();
    expect(mockGetFilterSettings).toHaveBeenCalledTimes(1);
    openSheet();
    await screen.findByTestId('filter-tab-advanced');
    expect(mockGetFilterSettings).toHaveBeenCalledTimes(2);
  });

  it('shows locks to a free user, explains on a tap, and "See Premium" closes the filters and opens Premium', async () => {
    account(false, {});
    await renderDeck();
    openSheet();
    fireEvent.press(await screen.findByTestId('filter-tab-advanced'));
    expect(screen.getAllByTestId('filter-premium-chip')).toHaveLength(KEYS.length);
    fireEvent.press(screen.getByTestId('filter-premium-drinking'));
    expect(screen.getByTestId('filter-premium-sheet')).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('filter-premium-see'));
    expect(mockNavigate).toHaveBeenCalledWith('Premium');
    await waitFor(() => expect(screen.queryByTestId('discover-filter-sheet')).toBeNull());
  });

  it('sends the count of a free user no Premium value', async () => {
    account(false, { smoking: ['NEVER'], minHeightCm: 170 }, ['smoking']);
    await renderDeck();
    openSheet();
    await screen.findByTestId('filter-tab-advanced');
    await waitFor(() => expect(mockCountFilters).toHaveBeenCalled());
    for (const call of mockCountFilters.mock.calls) {
      const params = call[0] as Record<string, unknown>;
      expect(params.smoking).toBeUndefined();
      expect(params.minHeightCm).toBeUndefined();
      expect(params.dealbreakers ?? []).not.toContain('smoking');
    }
  });

  it('shows a paused value, and removing it saves with `clear` while keeping the rest', async () => {
    account(false, { minAge: 30, smoking: ['NEVER'] }, ['smoking']);
    await renderDeck();
    openSheet();
    fireEvent.press(await screen.findByTestId('filter-tab-advanced'));
    expect(screen.getByTestId('filter-value-smoking').props.children).toBe('Paused · back with Premium');
    fireEvent.press(screen.getByTestId('filter-clear-smoking'));
    fireEvent.press(screen.getByTestId('filter-apply'));
    await waitFor(() => expect(mockSaveFilterSettings).toHaveBeenCalledTimes(1));
    const [body, clear] = mockSaveFilterSettings.mock.calls[0] as [Record<string, unknown>, string[]];
    expect(clear).toEqual(['smoking']);
    expect(body).toEqual({ minAge: 30, dealbreakers: [] });
  });

  it('applying a free filter leaves a paused value alone and sends no Premium value or `clear`', async () => {
    account(false, { smoking: ['NEVER'] }, ['smoking']);
    await renderDeck();
    openSheet();
    fireEvent.press(await screen.findByTestId('filter-open-verified'));
    fireEvent(screen.getByTestId('filter-verified'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    fireEvent.press(screen.getByTestId('filter-apply'));
    await waitFor(() => expect(mockSaveFilterSettings).toHaveBeenCalledTimes(1));
    expect(mockSaveFilterSettings.mock.calls[0]).toEqual([{ verifiedOnly: true, dealbreakers: [] }]);
    expect(mockGetFeed).toHaveBeenLastCalledWith({ verifiedOnly: true, dealbreakers: [] });
  });

  it('lets a Premium user set an Advanced filter and applies it to the feed and the account', async () => {
    account(true, {});
    await renderDeck();
    openSheet();
    fireEvent.press(await screen.findByTestId('filter-tab-advanced'));
    expect(screen.queryByTestId('filter-premium-chip')).toBeNull();
    fireEvent.press(screen.getByTestId('filter-open-smoking'));
    fireEvent.press(screen.getByTestId('filter-chip-smoking-NEVER'));
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    fireEvent.press(screen.getByTestId('filter-apply'));
    await waitFor(() => expect(mockSaveFilterSettings).toHaveBeenCalledTimes(1));
    expect(mockSaveFilterSettings.mock.calls[0]).toEqual([{ smoking: ['NEVER'], dealbreakers: [] }]);
  });

  it('on a 403 PREMIUM_FILTER_REQUIRED it re-reads the account and does not send again', async () => {
    account(true, {});
    await renderDeck();
    openSheet();
    fireEvent.press(await screen.findByTestId('filter-tab-advanced'));
    fireEvent.press(screen.getByTestId('filter-open-smoking'));
    fireEvent.press(screen.getByTestId('filter-chip-smoking-NEVER'));
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    mockSaveFilterSettings.mockRejectedValue({ response: { status: 403, data: { code: 'PREMIUM_FILTER_REQUIRED' } } });
    account(false, {});
    const reads = mockGetFilterSettings.mock.calls.length;
    fireEvent.press(screen.getByTestId('filter-apply'));
    await waitFor(() => expect(mockGetFilterSettings.mock.calls.length).toBeGreaterThan(reads));
    expect(mockSaveFilterSettings).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(mockGetFeed).toHaveBeenLastCalledWith({}));
  });

  it('shows no locks and no upsell when the server lists no Premium filter', async () => {
    mockGetFilterSettings.mockResolvedValue({
      filters: {},
      dealbreakers: [],
      runOut: false,
      updatedAt: null,
      premiumKeys: [],
      premium: false,
      paused: [],
    });
    await renderDeck();
    openSheet();
    await screen.findByTestId('filter-open-smoking');
    expect(screen.queryByTestId('filter-tab-advanced')).toBeNull();
    expect(screen.queryByTestId('filter-premium-chip')).toBeNull();
    expect(screen.queryByTestId('filter-advanced-free')).toBeNull();
  });
});
