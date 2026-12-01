import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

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

// Metric device: the height range opens in centimetres (the switch moves it to feet).
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en', measurementSystem: 'metric' }],
  getCalendars: () => [{ timeZone: 'Europe/Amsterdam' }],
}));

import { DiscoverFilterSheet } from '../filters/DiscoverFilterSheet';
import { COUNT_DEBOUNCE_MS } from '../filters/useFilterCount';
import { mergeFilters } from '../filters/model';
import { setLocaleForTests } from '../../../i18n';
import type { FeedFilterParams } from '../../../api/discover';

/** A profile that answered every field, so no row is locked unless a test says so. */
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

const setup = (overrides: FeedFilterParams = {}, server?: Parameters<typeof mergeFilters>[1], canReset = false) => {
  const view = mergeFilters(overrides, server);
  const handlers = { onApply: jest.fn(), onReset: jest.fn(), onClose: jest.fn(), onAddField: jest.fn() };
  render(<DiscoverFilterSheet visible view={view} overrides={overrides} canReset={canReset} {...handlers} />);
  return handlers;
};

const act2 = (testID: string, actionName: 'increment' | 'decrement', times = 1) => {
  for (let i = 0; i < times; i += 1) {
    fireEvent(screen.getByTestId(testID), 'accessibilityAction', { nativeEvent: { actionName } });
  }
};
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, COUNT_DEBOUNCE_MS + 50)); });

beforeEach(() => {
  jest.clearAllMocks();
  mockGetMyProfile.mockResolvedValue(FULL_PROFILE);
  mockCount.mockResolvedValue({ count: 25, capped: false });
});

describe('DiscoverFilterSheet (T-217)', () => {
  it('is one screen with Basics and Preferences, no tabs, and no repeated "Add this filter"', async () => {
    setup();
    expect(screen.getByRole('header', { name: 'Basics' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Preferences' })).toBeTruthy();
    expect(screen.queryByTestId('filter-tab-basic')).toBeNull();
    expect(screen.queryByText('Add this filter')).toBeNull();
    // one "Looking for" row, no second one
    expect(screen.getAllByText('Looking for')).toHaveLength(1);
    await settle();
  });

  it('says at the top, quietly and with a lock, that the preferences are private (the Vault promise, T-222)', async () => {
    setup();
    expect(screen.getByText("Your preferences are private. They're never shown to anyone.")).toBeTruthy();
    expect(screen.getByTestId('filter-privacy')).toBeTruthy();
    // it makes no claim about encryption: the filter settings are not stored encrypted
    expect(screen.queryByText(/encrypt/i)).toBeNull();
    await settle();
  });

  it('has the privacy line in Dutch too, and no "From your Vault" marker any more', async () => {
    setLocaleForTests('nl');
    setup({ minAge: 25, maxAge: 40, intentions: ['LONG_TERM'] });
    expect(screen.getByText('Je voorkeuren zijn privé. Ze worden aan niemand getoond.')).toBeTruthy();
    expect(screen.queryByTestId('filter-vault-marker')).toBeNull();
    setLocaleForTests(null);
    await settle();
  });

  it('shows the one-time "we moved your Vault preferences" line, reports it as shown, and is quiet otherwise', async () => {
    const onNoticeShown = jest.fn();
    const view = mergeFilters({});
    const props = { view, overrides: {}, canReset: false, onApply: jest.fn(), onReset: jest.fn(), onClose: jest.fn(), onAddField: jest.fn() };
    const first = render(<DiscoverFilterSheet visible movedNotice onNoticeShown={onNoticeShown} {...props} />);
    expect(screen.getByTestId('filter-moved-notice')).toBeTruthy();
    expect(screen.getByText(/We moved your Vault preferences here\. Dealbreakers work both ways/)).toBeTruthy();
    expect(onNoticeShown).toHaveBeenCalledTimes(1);
    first.unmount();
    render(<DiscoverFilterSheet visible movedNotice={false} onNoticeShown={onNoticeShown} {...props} />);
    expect(screen.queryByTestId('filter-moved-notice')).toBeNull();
    expect(onNoticeShown).toHaveBeenCalledTimes(1);
    await settle();
  });

  it('lists the fourteen preferences as noun rows that read "Open to all", each at least 56 pt', async () => {
    setup();
    for (const key of ['intentions', 'lookingFor', 'familyPlans', 'kids', 'height', 'languages', 'education', 'exercise', 'drinking', 'smoking', 'cannabis', 'starSign', 'interests', 'verified']) {
      expect(screen.getByTestId(`filter-row-${key}`).props.style).toMatchObject({ minHeight: 56 });
      expect(screen.getByTestId(`filter-value-${key}`).props.children).toBe('Open to all');
    }
    expect(screen.getByText('Qualities they value')).toBeTruthy();
    expect(screen.getByText('Cannabis')).toBeTruthy();
    expect(screen.getByText('Family plans')).toBeTruthy();
    await settle();
  });

  it('shows a set row with its summary and an × that clears it', async () => {
    setup({ smoking: ['NEVER', 'SOCIALLY'], dealbreakers: [] });
    expect(screen.getByTestId('filter-value-smoking').props.children).toBe('Non-smoker, Smokes socially');
    fireEvent.press(screen.getByTestId('filter-clear-smoking'));
    expect(screen.getByTestId('filter-value-smoking').props.children).toBe('Open to all');
    expect(screen.queryByTestId('filter-clear-smoking')).toBeNull();
    await settle();
  });

  it('opens a focused sheet with a question heading, chips and a Dealbreaker switch', async () => {
    const { onApply } = setup();
    fireEvent.press(screen.getByTestId('filter-open-smoking'));
    expect(screen.getByRole('header', { name: 'Do they smoke?' })).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-chip-smoking-NEVER'));
    expect(screen.getByText("Only show people who match. They won't see you either if you don't match theirs.")).toBeTruthy();
    fireEvent(screen.getByTestId('filter-dealbreaker'), 'valueChange', true);
    expect(screen.getByTestId('filter-dealbreaker-empty')).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    expect(screen.getByTestId('filter-value-smoking').props.children).toBe('Non-smoker');
    expect(screen.getByTestId('filter-dealbreaker-smoking')).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ smoking: ['NEVER'], dealbreakers: ['smoking'] }), []);
    await settle();
  });

  it('cannot make a dealbreaker of an empty preference, nor a fourth one', async () => {
    setup({
      smoking: ['NEVER'],
      drinking: ['RARELY'],
      kids: ['NONE'],
      starSign: ['LEO'],
      dealbreakers: ['smoking', 'drinking', 'kids'],
    });
    fireEvent.press(screen.getByTestId('filter-open-cannabis'));
    expect(screen.getByTestId('filter-dealbreaker-pick')).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    fireEvent.press(screen.getByTestId('filter-open-starSign'));
    expect(screen.getByTestId('filter-dealbreaker-full')).toBeTruthy();
    expect(screen.getByTestId('filter-dealbreaker').props.accessibilityState?.disabled ?? screen.getByTestId('filter-dealbreaker').props.disabled).toBeTruthy();
    await settle();
  });

  it('gives the verified preference a switch and the height one a range with its unit', async () => {
    const { onApply } = setup();
    fireEvent.press(screen.getByTestId('filter-open-verified'));
    fireEvent(screen.getByTestId('filter-verified'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    fireEvent.press(screen.getByTestId('filter-open-height'));
    act2('filter-height-low', 'increment', 3);
    fireEvent.press(screen.getByTestId('filter-preference-done'));
    expect(screen.getByTestId('filter-value-height').props.children).toBe('From 143 cm');
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ verifiedOnly: true, minHeightCm: 143 }), []);
    await settle();
  });

  it('edits the basics and the global "Show others if I run out" switch', async () => {
    const { onApply } = setup({}, { minAge: 25, maxAge: 40, sources: {} });
    expect(screen.getByTestId('filter-age-value').props.children).toBe('25–40');
    act2('filter-age-low', 'increment', 2);
    act2('filter-distance-high', 'decrement', 75);
    expect(screen.getByTestId('filter-distance-value').props.children).toBe('Up to 25 km');
    fireEvent(screen.getByTestId('filter-run-out'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ minAge: 27, maxAge: 40, maxDistanceKm: 25, runOut: true }), []);
    await settle();
  });

  it('says "Add yours first" for a preference the person never answered, and links to the editor', async () => {
    mockGetMyProfile.mockResolvedValue({ ...FULL_PROFILE, smoking: null, heightCm: null, starSign: 'PREFER_NOT_TO_SAY' });
    const { onAddField } = setup();
    expect(await screen.findByTestId('filter-locked-smoking')).toBeTruthy();
    expect(screen.getByTestId('filter-value-smoking').props.children).toBe('Add yours first');
    fireEvent.press(screen.getByTestId('filter-locked-smoking'));
    expect(onAddField).toHaveBeenCalledWith('smoking');
    fireEvent.press(screen.getByTestId('filter-locked-height'));
    expect(onAddField).toHaveBeenLastCalledWith('height');
    fireEvent.press(screen.getByTestId('filter-locked-starSign'));
    expect(onAddField).toHaveBeenLastCalledWith('starSign');
    // Basics and the answered preferences stay open
    expect(screen.getByTestId('filter-open-drinking')).toBeTruthy();
    expect(screen.getByTestId('filter-open-verified')).toBeTruthy();
    await settle();
  });

  it('says "Show it on your profile first" for a field the person hides, and links to the editor', async () => {
    mockGetMyProfile.mockResolvedValue({ ...FULL_PROFILE, hiddenFields: ['smoking'] });
    const { onAddField } = setup();
    expect(await screen.findByTestId('filter-locked-smoking')).toBeTruthy();
    expect(screen.getByTestId('filter-value-smoking').props.children).toBe('Show it on your profile first');
    fireEvent.press(screen.getByTestId('filter-locked-smoking'));
    expect(onAddField).toHaveBeenCalledWith('smoking');
    expect(screen.getByTestId('filter-open-drinking')).toBeTruthy();
    await settle();
  });

  it('keeps a set row usable even when the person has no answer of their own any more', async () => {
    mockGetMyProfile.mockResolvedValue({ ...FULL_PROFILE, smoking: null });
    setup({ smoking: ['NEVER'], dealbreakers: [] });
    await settle();
    expect(screen.getByTestId('filter-open-smoking')).toBeTruthy();
    expect(screen.getByTestId('filter-clear-smoking')).toBeTruthy();
  });

  it('fails closed when the profile cannot be read: only the always-open rows stay open', async () => {
    mockGetMyProfile.mockRejectedValue(new Error('offline'));
    setup();
    expect(await screen.findByTestId('filter-locked-smoking')).toBeTruthy();
    expect(screen.getByTestId('filter-open-intentions')).toBeTruthy();
    expect(screen.getByTestId('filter-open-verified')).toBeTruthy();
  });
});

describe('the sticky count button (T-217)', () => {
  it('reads "Show people" while loading, then "Show 25 people" from the debounced count', async () => {
    setup({ minAge: 30 });
    expect(screen.getByText('Show people')).toBeTruthy();
    expect(mockCount).not.toHaveBeenCalled();
    await settle();
    expect(mockCount).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Show 25 people')).toBeTruthy();
  });

  it('asks once for a burst of changes, with the draft as the feed would get it', async () => {
    setup();
    act2('filter-age-low', 'increment', 3);
    act2('filter-age-low', 'increment', 3);
    await settle();
    expect(mockCount).toHaveBeenCalledTimes(1);
    expect(mockCount.mock.calls[0]?.[0]).toMatchObject({ minAge: 24 });
  });

  it('reads "See who matches" for the one bucket of 0 to 4, which also reads right at 0', async () => {
    mockCount.mockResolvedValue({ count: null, few: true, capped: false });
    setup();
    await settle();
    expect(screen.getByText('See who matches')).toBeTruthy();
    // Nothing is narrowed in this setup, so there is nothing to loosen: no advice line.
    expect(screen.queryByTestId('filter-advice')).toBeNull();
  });

  it('reads "Show 50+ people" when capped and falls back to "Show people" on an error', async () => {
    mockCount.mockResolvedValue({ count: 50, capped: true });
    setup();
    await settle();
    expect(screen.getByText('Show 50+ people')).toBeTruthy();
    act2('filter-age-low', 'increment');
    mockCount.mockRejectedValue(new Error('429'));
    await settle();
    expect(screen.getByText('Show people')).toBeTruthy();
  });

  it('names the dealbreaker whose removal adds the most people when the count is low', async () => {
    mockCount.mockResolvedValue({ count: 5, capped: false, advice: { key: 'height', adds: 120, atLeast: false } });
    setup({ minHeightCm: 190, dealbreakers: ['height'] });
    await settle();
    expect(screen.getByTestId('filter-advice').props.children).toBe('Turning off Height adds about 120 people.');
  });
});

describe('Reset (T-217)', () => {
  it('sits in the header only when there is something to undo, and asks before it clears', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const { onReset } = setup({ minAge: 30 }, undefined, true);
    fireEvent.press(screen.getByTestId('filter-reset'));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(onReset).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    buttons.find((b) => b.style === 'cancel')?.onPress?.();
    expect(onReset).not.toHaveBeenCalled();
    buttons.find((b) => b.style === 'destructive')?.onPress?.();
    expect(onReset).toHaveBeenCalledTimes(1);
    alert.mockRestore();
    await settle();
  });

  it('is not there without overrides', async () => {
    setup();
    expect(screen.queryByTestId('filter-reset')).toBeNull();
    await settle();
    await waitFor(() => expect(screen.getByTestId('filter-apply')).toBeTruthy());
  });
});
