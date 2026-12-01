import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('../../profileDetails/useProfileOptions', () => ({
  useProfileOptions: () => jest.requireActual('../../profileDetails/bundledOptions').BUNDLED_PROFILE_OPTIONS,
}));
const mockGetMyProfile = jest.fn();
jest.mock('../../../api/profile', () => ({
  profileApi: { getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a) },
}));
const mockCount = jest.fn();
jest.mock('../../../api/discover', () => ({
  ...jest.requireActual('../../../api/discover'),
  discoveryApi: { countFilters: (...a: unknown[]) => mockCount(...a) },
}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en', measurementSystem: 'metric' }],
  getCalendars: () => [{ timeZone: 'Europe/Amsterdam' }],
}));

import type { FeedFilterParams, FilterAccess } from '../../../api/discover';
import { DiscoverFilterSheet } from '../filters/DiscoverFilterSheet';
import { mergeFilters } from '../filters/model';
import { pausedPrefs, toWire } from '../filters/premiumAccess';
import type { PrefKey } from '../filters/types';
import { COUNT_DEBOUNCE_MS } from '../filters/useFilterCount';

const PREMIUM_KEYS = ['height', 'lookingFor', 'education', 'exercise', 'drinking', 'smoking', 'cannabis', 'starSign', 'interests'];
const FREE: FilterAccess = { premiumKeys: PREMIUM_KEYS, premium: false };
const PREMIUM: FilterAccess = { premiumKeys: PREMIUM_KEYS, premium: true };

const FULL_PROFILE = {
  kidsWants: 'WANTS',
  kidsHas: 'NONE',
  heightCm: 180,
  languages: ['nl'],
  educationLevel: 'BACHELORS',
  exercise: 'ACTIVE',
  drinking: 'SOCIALLY',
  smoking: 'NEVER',
  lookingFor: ['kindness'],
  cannabis: 'NEVER',
  starSign: 'LEO',
  interests: ['hiking'],
};

/** The sheet as the deck mounts it: the view reads what is sent (no Premium values without Premium). */
const setup = (access: FilterAccess, saved: FeedFilterParams = {}) => {
  const view = mergeFilters(toWire(saved, access));
  const handlers = {
    onApply: jest.fn(),
    onReset: jest.fn(),
    onClose: jest.fn(),
    onAddField: jest.fn(),
    onOpenPremium: jest.fn(),
  };
  render(
    <DiscoverFilterSheet
      visible
      view={view}
      overrides={saved}
      canReset={false}
      access={access}
      pausedKeys={pausedPrefs(saved, access) as readonly PrefKey[]}
      {...handlers}
    />,
  );
  return handlers;
};
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, COUNT_DEBOUNCE_MS + 50));
  });
const openAdvanced = () => fireEvent.press(screen.getByTestId('filter-tab-advanced'));

beforeEach(() => {
  jest.clearAllMocks();
  mockGetMyProfile.mockResolvedValue(FULL_PROFILE);
  mockCount.mockResolvedValue({ count: 25, capped: false });
});

describe('DiscoverFilterSheet Basic and Advanced (T-228)', () => {
  it('splits by the server list: Basic keeps age, distance, run-out and the free preferences', async () => {
    setup(FREE);
    expect(screen.getByTestId('filter-tab-basic')).toBeTruthy();
    expect(screen.getByTestId('filter-tab-advanced')).toBeTruthy();
    expect(screen.getByText('Advanced')).toBeTruthy();
    expect(screen.getByTestId('filter-run-out')).toBeTruthy();
    for (const key of ['intentions', 'familyPlans', 'kids', 'languages', 'verified']) {
      expect(screen.getByTestId(`filter-row-${key}`)).toBeTruthy();
    }
    for (const key of PREMIUM_KEYS) expect(screen.queryByTestId(`filter-row-${key}`)).toBeNull();
    expect(screen.queryByTestId('filter-premium-chip')).toBeNull();
    await settle();
  });

  it('shows every Advanced row to a free user with a lock and a quiet Premium chip, and one calm line', async () => {
    setup(FREE);
    openAdvanced();
    expect(screen.getByText('Your basics are always free. Advanced filters come with Premium.')).toBeTruthy();
    for (const key of PREMIUM_KEYS) {
      expect(screen.getByTestId(`filter-row-${key}`)).toBeTruthy();
      expect(screen.getByTestId(`filter-premium-${key}`)).toBeTruthy();
    }
    expect(screen.getAllByTestId('filter-premium-chip')).toHaveLength(PREMIUM_KEYS.length);
    expect(screen.getAllByTestId('icon-lock', { includeHiddenElements: true }).length).toBeGreaterThanOrEqual(PREMIUM_KEYS.length);
    // nothing opens by itself
    expect(screen.queryByTestId('filter-premium-sheet')).toBeNull();
    await settle();
  });

  it('opens the explainer on a tap: the question, what it does, that it comes with Premium, two buttons', async () => {
    const { onOpenPremium, onClose } = setup(FREE);
    openAdvanced();
    fireEvent.press(screen.getByTestId('filter-premium-smoking'));
    expect(screen.getByRole('header', { name: 'Do they smoke?' })).toBeTruthy();
    expect(screen.getByTestId('filter-premium-what').props.children).toContain('dealbreaker');
    expect(screen.getByText('This filter comes with Premium.')).toBeTruthy();
    expect(screen.queryByTestId('filter-preference-sheet')).toBeNull();

    // "Not now" closes only the explainer
    fireEvent.press(screen.getByTestId('filter-premium-not-now'));
    expect(screen.queryByTestId('filter-premium-see')).toBeNull();
    expect(onOpenPremium).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('filter-premium-smoking'));
    fireEvent.press(screen.getByTestId('filter-premium-see'));
    expect(onOpenPremium).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    await settle();
  });

  it('adds a line on the height explainer that height is self-reported', async () => {
    setup(FREE);
    openAdvanced();
    fireEvent.press(screen.getByTestId('filter-premium-height'));
    expect(screen.getByTestId('filter-premium-self-reported')).toBeTruthy();
    await settle();
  });

  it('never carries a Premium value to the count or to Apply for a free user', async () => {
    const saved: FeedFilterParams = { minAge: 30, smoking: ['NEVER'], dealbreakers: ['smoking'], minHeightCm: 170 };
    const { onApply } = setup(FREE, saved);
    await settle();
    const sent = mockCount.mock.calls.at(-1)?.[0] as Record<string, unknown>;
    expect(sent).toMatchObject({ minAge: 30 });
    expect(sent.smoking).toBeUndefined();
    expect(sent.minHeightCm).toBeUndefined();
    expect(sent.dealbreakers).toEqual([]);
    fireEvent.press(screen.getByTestId('filter-apply'));
    // the draft has none either: the paused values are not in it
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ smoking: [], minHeightCm: 140 }), []);
  });

  it('reads a paused value as "Paused · back with Premium", and the × clears it for the server', async () => {
    const saved: FeedFilterParams = { smoking: ['NEVER'], dealbreakers: ['smoking'] };
    const { onApply } = setup(FREE, saved);
    openAdvanced();
    expect(screen.getByTestId('filter-value-smoking').props.children).toBe('Paused · back with Premium');
    // the other rows are still plain locks
    expect(screen.getByTestId('filter-premium-height')).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-clear-smoking'));
    expect(screen.queryByText('Paused · back with Premium')).toBeNull();
    expect(screen.getByTestId('filter-premium-smoking')).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.anything(), ['smoking']);
    await settle();
  });

  it('opens the explainer from a paused row too, and a paused dealbreaker still counts towards the three', async () => {
    const saved: FeedFilterParams = {
      languages: ['nl'],
      kids: ['NONE'],
      intentions: ['LONG_TERM'],
      smoking: ['NEVER'],
      dealbreakers: ['smoking', 'languages'],
    };
    setup(FREE, saved);
    openAdvanced();
    fireEvent.press(screen.getByTestId('filter-premium-smoking'));
    expect(screen.getByTestId('filter-premium-see')).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-premium-not-now'));
    // Basic: one more dealbreaker fits (smoking paused + languages + this), a fourth does not
    fireEvent.press(screen.getByTestId('filter-tab-basic'));
    fireEvent.press(screen.getByTestId('filter-open-kids'));
    fireEvent(screen.getByTestId('filter-dealbreaker'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    fireEvent.press(screen.getByTestId('filter-open-intentions'));
    expect(screen.getByTestId('filter-dealbreaker-full')).toBeTruthy();
    await settle();
  });

  it('lets a Premium user set an Advanced filter, with the count on the Advanced segment', async () => {
    const { onApply } = setup(PREMIUM);
    expect(screen.getByText('Advanced')).toBeTruthy();
    openAdvanced();
    expect(screen.queryByTestId('filter-premium-chip')).toBeNull();
    expect(screen.queryByTestId('filter-advanced-free')).toBeNull();
    fireEvent.press(screen.getByTestId('filter-open-smoking'));
    fireEvent.press(screen.getByTestId('filter-chip-smoking-NEVER'));
    fireEvent(screen.getByTestId('filter-dealbreaker'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    expect(screen.getByText('Advanced · 1')).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ smoking: ['NEVER'], dealbreakers: ['smoking'] }), []);
    await settle();
  });

  it('lets a Premium user filter by interests and shows the self-reported line in the height sheet', async () => {
    const { onApply } = setup(PREMIUM);
    openAdvanced();
    fireEvent.press(screen.getByTestId('filter-open-interests'));
    expect(screen.getByRole('header', { name: 'What are they into?' })).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-chip-interests-hiking'));
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    fireEvent.press(screen.getByTestId('filter-open-height'));
    expect(screen.getByTestId('filter-height-self-reported')).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ interests: ['hiking'] }), []);
    await settle();
  });

  it('shows one list with no locks, no tabs and no upsell when the server lists no Premium filter', async () => {
    setup({ premiumKeys: [], premium: false });
    expect(screen.queryByTestId('filter-tab-basic')).toBeNull();
    expect(screen.queryByTestId('filter-premium-chip')).toBeNull();
    expect(screen.queryByTestId('filter-advanced-free')).toBeNull();
    expect(screen.queryByText(/Premium/)).toBeNull();
    for (const key of ['smoking', 'height', 'interests']) {
      expect(screen.getByTestId(`filter-open-${key}`)).toBeTruthy();
    }
    await settle();
  });

  it('shows no lock while the answer is still loading (the default access)', async () => {
    const view = mergeFilters({});
    render(
      <DiscoverFilterSheet
        visible
        view={view}
        overrides={{}}
        canReset={false}
        onApply={jest.fn()}
        onReset={jest.fn()}
        onClose={jest.fn()}
        onAddField={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('filter-premium-chip')).toBeNull();
    expect(screen.getByTestId('filter-open-smoking')).toBeTruthy();
    await settle();
  });

  it('keeps the count button free of any upsell', async () => {
    setup(FREE);
    openAdvanced();
    await settle();
    expect(screen.getByTestId('filter-apply')).toBeTruthy();
    expect(screen.getByText('Show 25 people')).toBeTruthy();
    mockCount.mockResolvedValue({ count: null, few: true, capped: false });
    fireEvent.press(screen.getByTestId('filter-tab-basic'));
    fireEvent.press(screen.getByTestId('filter-open-verified'));
    fireEvent(screen.getByTestId('filter-verified'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    await settle();
    expect(screen.getByText('See who matches')).toBeTruthy();
    expect(screen.queryByText('Show fewer than 5 people')).toBeNull();
  });
});
