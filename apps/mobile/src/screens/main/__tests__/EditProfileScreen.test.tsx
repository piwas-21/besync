import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

const mockRoute = jest.fn();
const mockEditor = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useRoute: () => mockRoute(),
}));
jest.mock('../../../features/editProfile/editor/ProfileEditor', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: MockText } = require('react-native');
  return {
    ProfileEditor: (props: unknown) => {
      mockEditor(props);
      return <MockText>profile-editor</MockText>;
    },
  };
});

import { EditProfileScreen } from '../EditProfileScreen';

describe('EditProfileScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows the profile editor with the route params (the focus anchor reaches it)', async () => {
    mockRoute.mockReturnValue({ params: { mode: 'edit', focus: 'height' } });
    render(<EditProfileScreen />);
    await act(async () => undefined);
    expect(screen.getByText('profile-editor')).toBeTruthy();
    expect(mockEditor).toHaveBeenCalledWith({ params: { mode: 'edit', focus: 'height' } });
  });

  it('shows the editor, not a create form, when opened without params (profiles are created in Onboarding)', async () => {
    mockRoute.mockReturnValue({ params: undefined });
    render(<EditProfileScreen />);
    await act(async () => undefined);
    expect(screen.getByText('profile-editor')).toBeTruthy();
    expect(mockEditor).toHaveBeenCalledWith({ params: { mode: 'edit' } });
  });
});
