import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../../design';
import { setLocaleForTests } from '../../../../i18n';
import { InterestPicker } from '../InterestPicker';
import { KeyPicker } from '../KeyPicker';
import { LookingForPicker } from '../LookingForPicker';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

const wrap = (node: React.ReactElement) => render(<ThemeProvider scheme="light">{node}</ThemeProvider>);

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

describe('pickers keep stored keys the current list does not know removable', () => {
  it('shows an unknown selected interest under Other and lets it be removed at the limit', () => {
    const onToggle = jest.fn();
    wrap(
      <InterestPicker
        options={[{ key: 'hiking', category: 'outdoors' }, { key: 'yoga', category: 'sport' }]}
        selected={['hiking', 'padel']}
        max={2}
        onToggle={onToggle}
      />,
    );
    expect(screen.getByText('Other')).toBeTruthy();
    const padel = screen.getByRole('button', { name: 'Padel' });
    expect(padel.props.accessibilityState).toEqual(expect.objectContaining({ selected: true, disabled: false }));
    fireEvent.press(padel);
    expect(onToggle).toHaveBeenCalledWith('padel');
  });

  it('shows an unknown selected quality', () => {
    const onToggle = jest.fn();
    wrap(<LookingForPicker keys={['kindness']} selected={['patience']} max={1} onToggle={onToggle} />);
    fireEvent.press(screen.getByText('Patience'));
    expect(onToggle).toHaveBeenCalledWith('patience');
  });

  it('KeyPicker shows only known keys and counts only them (the server answers 400 for the rest)', () => {
    wrap(<KeyPicker keys={['kindness', 'honesty']} label={(k) => k} selected={['kindness', 'retired']} max={2} onToggle={jest.fn()} />);
    expect(screen.queryByText('retired')).toBeNull();
    expect(screen.getByText('1 of 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'honesty' }).props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: false }),
    );
  });
});
