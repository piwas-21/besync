import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('@react-native-community/slider', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: View };
});
jest.mock('../../profileDetails/useProfileOptions', () => ({
  useProfileOptions: () => jest.requireActual('../../profileDetails/bundledOptions').BUNDLED_PROFILE_OPTIONS,
}));
jest.mock('../../../api/profile', () => ({
  profileApi: { getOptions: jest.fn().mockRejectedValue(new Error('offline')) },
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

describe('DiscoverFilterSheet', () => {
  it('opens on the filters in effect and shows "No limit" at 100 km', () => {
    setup(mergeFilters({}, { minAge: 25, maxAge: 40, sources: {} }));
    expect(screen.getByTestId('filter-age-label').props.children).toBe('25 to 40');
    expect(screen.getByText('No limit')).toBeTruthy();
  });

  it('applies the edited draft: age, distance and chips from the existing option labels', () => {
    const { onApply } = setup();
    fireEvent(screen.getByTestId('filter-age-min'), 'valueChange', 28);
    fireEvent(screen.getByTestId('filter-age-max'), 'valueChange', 35);
    fireEvent(screen.getByTestId('filter-distance'), 'valueChange', 25);
    expect(screen.getByText('25 km')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Life partner' }));
    fireEvent.press(screen.getByTestId('filter-chip-languages-nl'));
    fireEvent.press(screen.getByRole('button', { name: 'Wants kids' }));
    fireEvent.press(screen.getByRole('button', { name: 'Non-smoker' }));
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith({
      minAge: 28,
      maxAge: 35,
      maxDistanceKm: 25,
      intentions: ['LONG_TERM_PARTNER'],
      languages: ['nl'],
      familyPlans: ['WANTS'],
      smoking: ['NEVER'],
    });
  });

  it('pushes max age up when min passes it', () => {
    const { onApply } = setup(mergeFilters({}, { minAge: 30, maxAge: 40, sources: {} }));
    fireEvent(screen.getByTestId('filter-age-min'), 'valueChange', 60);
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ minAge: 60, maxAge: 60 }));
  });

  it('deselecting a chip removes it', () => {
    const { onApply } = setup(mergeFilters({}, { smoking: ['NEVER'], sources: {} }));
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
    expect(screen.getByTestId('filter-distance').props.disabled).toBe(true);
    expect(screen.getByTestId('filter-distance-hint')).toBeTruthy();
  });

  it('offers Reset only when there are overrides, and Reset calls back', () => {
    const first = setup(mergeFilters({}), false);
    expect(screen.queryByTestId('filter-reset')).toBeNull();
    expect(first.onReset).not.toHaveBeenCalled();
  });

  it('Reset calls back when there are overrides', () => {
    const { onReset } = setup(mergeFilters({ minAge: 30 }), true);
    fireEvent.press(screen.getByTestId('filter-reset'));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('stops at 5 languages: other chips are disabled and a hint shows', () => {
    const { onApply } = setup(mergeFilters({}, { languages: ['nl', 'en', 'de', 'fr', 'es'], sources: {} }));
    expect(screen.getByTestId('filter-limit-languages')).toBeTruthy();
    const extra = screen.getByTestId('filter-chip-languages-it');
    expect(extra.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(extra);
    fireEvent.press(screen.getByTestId('filter-apply'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ languages: ['nl', 'en', 'de', 'fr', 'es'] }));
    // A selected one can still be removed, which frees the others.
    fireEvent.press(screen.getByTestId('filter-chip-languages-nl'));
    expect(screen.queryByTestId('filter-limit-languages')).toBeNull();
    expect(screen.getByTestId('filter-chip-languages-it').props.accessibilityState.disabled).toBe(false);
  });

  it('has no religion or politics filter and no Premium wording', () => {
    setup();
    expect(screen.queryByText(/religion|politic|premium|upgrade/i)).toBeNull();
  });
});
