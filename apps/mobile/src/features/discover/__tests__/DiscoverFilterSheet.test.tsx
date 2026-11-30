import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('../../profileDetails/useProfileOptions', () => ({
  useProfileOptions: () => jest.requireActual('../../profileDetails/bundledOptions').BUNDLED_PROFILE_OPTIONS,
}));
jest.mock('../../../api/profile', () => ({
  profileApi: { getOptions: jest.fn().mockRejectedValue(new Error('offline')) },
}));

// Metric device: the height range opens in centimetres (the switch moves it to feet).
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en', measurementSystem: 'metric' }],
  getCalendars: () => [{ timeZone: 'Europe/Amsterdam' }],
}));

import { DiscoverFilterSheet } from '../filters/DiscoverFilterSheet';
import { mergeFilters } from '../filters/model';

const setup = (view = mergeFilters({}), canReset = false) => {
  const onApply = jest.fn();
  const onReset = jest.fn();
  const onClose = jest.fn();
  render(<DiscoverFilterSheet visible view={view} canReset={canReset} onClose={onClose} onApply={onApply} onReset={onReset} />);
  return { onApply, onReset, onClose };
};

const act = (testID: string, actionName: 'increment' | 'decrement', times = 1) => {
  for (let i = 0; i < times; i += 1) {
    fireEvent(screen.getByTestId(testID), 'accessibilityAction', { nativeEvent: { actionName } });
  }
};
const advanced = () => fireEvent.press(screen.getByTestId('filter-tab-advanced'));

describe('DiscoverFilterSheet', () => {
  it('opens on Basic with question-style headings and the filters in effect', () => {
    setup(mergeFilters({}, { minAge: 25, maxAge: 40, sources: {} }));
    expect(screen.getByRole('header', { name: 'How old are they?' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'How far away are they?' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'What are they looking for?' })).toBeTruthy();
    expect(screen.getByTestId('filter-age-value').props.children).toBe('25–40');
    expect(screen.getByTestId('filter-distance-value').props.children).toBe('No limit');
    expect(screen.getByTestId('filter-tab-basic').props.accessibilityState.selected).toBe(true);
  });

  it('gives each age thumb an adjustable role, a label and an accessibilityValue', () => {
    setup(mergeFilters({}, { minAge: 25, maxAge: 40, sources: {} }));
    const low = screen.getByTestId('filter-age-low');
    const high = screen.getByTestId('filter-age-high');
    expect(low.props.accessibilityRole).toBe('adjustable');
    expect(low.props.accessibilityLabel).toBe('Minimum age');
    expect(low.props.accessibilityValue).toEqual({ min: 18, max: 80, now: 25, text: '25 years' });
    expect(high.props.accessibilityLabel).toBe('Maximum age');
    expect(high.props.accessibilityValue).toMatchObject({ now: 40 });
    act('filter-age-low', 'increment', 2);
    expect(screen.getByTestId('filter-age-low').props.accessibilityValue.now).toBe(27);
  });

  it('applies the edited draft: age, distance and chips', () => {
    const { onApply } = setup();
    act('filter-age-low', 'increment', 10);
    act('filter-age-high', 'decrement', 45);
    act('filter-distance-high', 'decrement', 75);
    expect(screen.getByTestId('filter-distance-value').props.children).toBe('Up to 25 km');
    fireEvent.press(screen.getByRole('button', { name: 'Life partner' }));
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ minAge: 28, maxAge: 35, maxDistanceKm: 25, intentions: ['LONG_TERM_PARTNER'] }),
    );
  });

  it('pushes max age up when min passes it', () => {
    const { onApply } = setup(mergeFilters({}, { minAge: 79, maxAge: 79, sources: {} }));
    act('filter-age-low', 'increment', 5);
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ minAge: 80, maxAge: 80 }));
  });

  it('shows the flexible toggle only for a set filter and records it', () => {
    const { onApply } = setup();
    expect(screen.queryByTestId('filter-flexible-age')).toBeNull();
    act('filter-age-low', 'increment', 7);
    const toggle = screen.getByTestId('filter-flexible-age');
    expect(toggle.props.accessibilityLabel).toBe('Show me people outside this range');
    fireEvent(toggle, 'valueChange', true);
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ minAge: 25, flexible: ['age'] }));
  });

  it('a list on Basic has its own flexible toggle once something is picked', () => {
    const { onApply } = setup();
    expect(screen.queryByTestId('filter-flexible-intentions')).toBeNull();
    fireEvent.press(screen.getByTestId('filter-chip-intentions-CASUAL'));
    fireEvent(screen.getByTestId('filter-flexible-intentions'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ intentions: ['CASUAL'], flexible: ['intentions'] }));
  });

  it('verified only: toggles, and the What is this link shows one sentence', () => {
    const { onApply } = setup();
    expect(screen.queryByTestId('filter-verified-explain')).toBeNull();
    fireEvent.press(screen.getByTestId('filter-verified-what'));
    expect(screen.getByTestId('filter-verified-explain')).toBeTruthy();
    fireEvent(screen.getByTestId('filter-verified'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ verifiedOnly: true }));
  });

  it('Advanced lists "Add this filter" rows; adding one opens its choices', () => {
    const { onApply } = setup();
    advanced();
    expect(screen.getAllByText('Add this filter').length).toBeGreaterThanOrEqual(8);
    expect(screen.queryByTestId('filter-chip-interests-hiking')).toBeNull();
    fireEvent.press(screen.getByTestId('filter-add-interests'));
    expect(screen.getByRole('header', { name: 'What are they into?' })).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-chip-interests-hiking'));
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ interests: ['hiking'] }));
  });

  it('a set advanced filter shows its value and an X that clears it (and its flexible mode)', () => {
    const { onApply } = setup(mergeFilters({}, { starSign: ['LEO'], flexible: ['starSign'], sources: {} }));
    advanced();
    expect(screen.getByTestId('filter-value-starSign').props.children).toBe('Leo');
    fireEvent.press(screen.getByTestId('filter-clear-starSign'));
    expect(screen.queryByTestId('filter-value-starSign')).toBeNull();
    expect(screen.getByTestId('filter-add-starSign')).toBeTruthy();
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ starSign: [], flexible: [] }));
  });

  it('height uses the same range control, with a flexible toggle', () => {
    const { onApply } = setup();
    advanced();
    fireEvent.press(screen.getByTestId('filter-add-height'));
    expect(screen.getByTestId('filter-height-value').props.children).toBe('Any height');
    act('filter-height-low', 'increment', 30);
    act('filter-height-high', 'decrement', 20);
    expect(screen.getByTestId('filter-height-value').props.children).toBe('170–190 cm');
    fireEvent(screen.getByTestId('filter-flexible-height'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ minHeightCm: 170, maxHeightCm: 190, flexible: ['height'] }),
    );
  });

  it('height has a cm / ft switch that rewrites the heading and the spoken value', () => {
    setup();
    advanced();
    fireEvent.press(screen.getByTestId('filter-add-height'));
    act('filter-height-low', 'increment', 25);
    act('filter-height-high', 'decrement', 25);
    expect(screen.getByTestId('filter-height-value').props.children).toBe('165–185 cm');
    expect(screen.getByTestId('filter-height-unit-cm').props.accessibilityState.selected).toBe(true);
    fireEvent.press(screen.getByTestId('filter-height-unit-ft'));
    expect(screen.getByTestId('filter-height-value').props.children).toBe('5\'5"–6\'1"');
    expect(screen.getByTestId('filter-height-low').props.accessibilityValue.text).toBe('5\'5"');
  });

  it('age and distance show their live value above the track, with the open ends', () => {
    setup();
    expect(screen.getByTestId('filter-age-value').props.children).toBe('18–80+');
    expect(screen.getByTestId('filter-age-high').props.accessibilityValue).toMatchObject({ now: 80, text: '80 years or older' });
    act('filter-distance-high', 'decrement', 60);
    expect(screen.getByTestId('filter-distance-value').props.children).toBe('Up to 40 km');
    act('filter-distance-high', 'increment', 60);
    expect(screen.getByTestId('filter-distance-value').props.children).toBe('No limit');
  });

  it('deselecting a chip removes it', () => {
    const { onApply } = setup(mergeFilters({}, { smoking: ['NEVER'], sources: {} }));
    advanced();
    fireEvent.press(screen.getByTestId('filter-toggle-smoking'));
    fireEvent.press(screen.getByTestId('filter-chip-smoking-NEVER'));
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ smoking: [] }));
  });

  it('marks Vault-sourced filters, and the mark goes once the person changes them', () => {
    setup(mergeFilters({}, { intentions: ['LONG_TERM'], sources: { intentions: 'vault' } }));
    expect(screen.getAllByText('From your Vault')).toHaveLength(1);
    fireEvent.press(screen.getByTestId('filter-chip-intentions-CASUAL'));
    expect(screen.queryByText('From your Vault')).toBeNull();
  });

  it('disables distance with a hint when the server could not apply it', () => {
    setup(mergeFilters({}, { sources: {}, distanceUnavailable: true }));
    expect(screen.getByTestId('filter-distance-high').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId('filter-distance-hint')).toBeTruthy();
  });

  it('offers Reset only when there are overrides, and Reset calls back', () => {
    setup(mergeFilters({}), false);
    expect(screen.queryByTestId('filter-reset')).toBeNull();
  });

  it('Reset calls back when there are overrides', () => {
    const { onReset } = setup(mergeFilters({ minAge: 30 }), true);
    fireEvent.press(screen.getByTestId('filter-reset'));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('stops at 5 languages: other chips are disabled and a hint shows', () => {
    const { onApply } = setup(mergeFilters({}, { languages: ['nl', 'en', 'de', 'fr', 'es'], sources: {} }));
    advanced();
    fireEvent.press(screen.getByTestId('filter-toggle-languages'));
    expect(screen.getByTestId('filter-limit-languages')).toBeTruthy();
    const extra = screen.getByTestId('filter-chip-languages-it');
    expect(extra.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(extra);
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ languages: ['nl', 'en', 'de', 'fr', 'es'] }));
    fireEvent.press(screen.getByTestId('filter-chip-languages-nl'));
    expect(screen.queryByTestId('filter-limit-languages')).toBeNull();
  });

  it('has no religion or politics filter and no Premium wording, on either tab', () => {
    setup();
    expect(screen.queryByText(/religion|politic|premium|upgrade/i)).toBeNull();
    advanced();
    expect(screen.queryByText(/religion|politic|premium|upgrade/i)).toBeNull();
  });
});
