import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

import { ProfileMenu } from '../ProfileMenu';

beforeEach(() => {
  mockNavigate.mockClear();
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

const renderMenu = () =>
  render(
    <ThemeProvider scheme="light">
      <ProfileMenu />
    </ThemeProvider>,
  );

describe('ProfileMenu', () => {
  it('has one "Edit profile" row, and no separate details row any more', () => {
    renderMenu();
    expect(screen.getAllByRole('button', { name: 'Edit profile' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Your details' })).toBeNull();
  });

  it('leaves "Edit profile" out when the identity card already offers it', () => {
    render(
      <ThemeProvider scheme="light">
        <ProfileMenu hideEdit />
      </ThemeProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Edit profile' })).toBeNull();
    expect(screen.getByRole('button', { name: 'My prompts' })).toBeTruthy();
  });

  it('lists the rows in two groups with Premium alone in the second, and no Vault row (T-222)', () => {
    renderMenu();
    const rows = screen.getAllByRole('button').map((row) => row.props.accessibilityLabel);
    expect(rows).toEqual(['Edit profile', 'My prompts', 'Sync Signals', 'Premium']);
  });

  it('opens the editor in edit mode, and no DetailsEdit route is ever navigated to', () => {
    renderMenu();
    fireEvent.press(screen.getByRole('button', { name: 'Edit profile' }));
    expect(mockNavigate).toHaveBeenCalledWith('EditProfile', { mode: 'edit' });
    for (const row of screen.getAllByRole('button')) fireEvent.press(row);
    expect(mockNavigate.mock.calls.map((call) => call[0])).not.toContain('DetailsEdit');
  });
});
