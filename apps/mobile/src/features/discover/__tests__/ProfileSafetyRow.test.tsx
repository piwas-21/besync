import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider, lightColors } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import { ProfileSafetyRow } from '../ProfileSafetyRow';

const renderRow = (onPress = jest.fn(), name = 'Sam') => {
  render(
    <ThemeProvider scheme="light">
      <ProfileSafetyRow name={name} onPress={onPress} />
    </ThemeProvider>,
  );
  return onPress;
};

afterEach(() => setLocaleForTests(null));

describe('ProfileSafetyRow', () => {
  it('is one button that says what it opens, and runs onPress', () => {
    setLocaleForTests('en');
    const onPress = renderRow();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByText('Report or block Sam')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Report or block Sam' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is neutral: secondary text colour, no underline, no red, a shield icon', () => {
    setLocaleForTests('en');
    renderRow();
    const style = StyleSheet.flatten(screen.getByText('Report or block Sam').props.style);
    expect(style.color).toBe(lightColors.textSecondary);
    expect(style.color).not.toBe(lightColors.danger);
    expect(style.textDecorationLine).toBeUndefined();
    expect(screen.getByTestId('icon-safety', { hidden: true })).toBeTruthy();
  });

  it('wraps instead of clipping, and keeps a 44pt target', () => {
    setLocaleForTests('en');
    renderRow(jest.fn(), 'A very long first name indeed');
    const text = screen.getByText('Report or block A very long first name indeed');
    expect(text.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(text.props.style).flexShrink).toBe(1);
    const row = screen.getByRole('button');
    expect(StyleSheet.flatten(row.props.style).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('reads Dutch', () => {
    setLocaleForTests('nl');
    renderRow();
    expect(screen.getByText('Sam melden of blokkeren')).toBeTruthy();
  });
});
