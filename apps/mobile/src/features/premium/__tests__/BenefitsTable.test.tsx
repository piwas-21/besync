import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { BenefitsTable } from '../BenefitsTable';
import { BENEFITS } from '../benefits';
import { setLocaleForTests } from '../../../i18n';

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

describe('BenefitsTable', () => {
  it('renders a row for every benefit', () => {
    render(<BenefitsTable />);
    for (const b of BENEFITS) expect(screen.getByTestId(`benefit-${b.id}`)).toBeTruthy();
    // The column header is hidden from screen readers (each row already says free/Premium).
    expect(screen.getByText('Free', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Premium', { includeHiddenElements: true })).toBeTruthy();
  });

  it('reads each row as one sentence', () => {
    render(<BenefitsTable />);
    expect(screen.getByLabelText('Daily picks: free 10, Premium 25')).toBeTruthy();
    expect(screen.getByLabelText('Sync Signals per day: free 1, Premium 5')).toBeTruthy();
    expect(screen.getByLabelText('See who liked you: free not included, Premium included')).toBeTruthy();
    expect(screen.getByLabelText('Verification: free for everyone')).toBeTruthy();
    expect(screen.getByLabelText('Block and report: free for everyone')).toBeTruthy();
  });

  it('has an About button per row with a 44pt target', () => {
    render(<BenefitsTable />);
    const button = screen.getByLabelText('About Daily picks');
    expect(button.props.accessibilityRole).toBe('button');
    expect(screen.getAllByLabelText(/^About /)).toHaveLength(BENEFITS.length);
    const style = ([] as object[]).concat(button.props.style).flat(3).reduce((a, s) => ({ ...a, ...s }), {});
    expect(style).toMatchObject({ width: 44, height: 44 });
  });

  it('opens a sheet with that row explanation, filled with the numbers', () => {
    render(<BenefitsTable />);
    expect(screen.queryByTestId('benefit-sheet')).toBeNull();
    fireEvent.press(screen.getByLabelText('About Daily picks'));
    expect(screen.getByText(/Free gives you 10 a day, a pass gives you 25\./)).toBeTruthy();
  });

  it('explains the locked likes view honestly', () => {
    render(<BenefitsTable />);
    fireEvent.press(screen.getByLabelText('About See who liked you'));
    expect(screen.getByText(/we show no count/)).toBeTruthy();
  });

  it('speaks Dutch', () => {
    setLocaleForTests('nl');
    render(<BenefitsTable />);
    expect(screen.getByLabelText('Dagelijkse picks: gratis 10, Premium 25')).toBeTruthy();
    expect(screen.getByLabelText('Over Dagelijkse picks')).toBeTruthy();
  });
});
