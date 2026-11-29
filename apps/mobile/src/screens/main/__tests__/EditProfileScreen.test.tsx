import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockGoBack = jest.fn();
const mockRoute = jest.fn();
const mockGetMyProfile = jest.fn();
const mockUpdateProfile = jest.fn();
const mockCreateProfile = jest.fn();
const mockPhotoManager = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
  useRoute: () => mockRoute(),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../../../api', () => ({
  profileApi: {
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
    updateProfile: (...a: unknown[]) => mockUpdateProfile(...a),
    createProfile: (...a: unknown[]) => mockCreateProfile(...a),
  },
}));
jest.mock('../../../hooks/usePhotoManager', () => ({
  usePhotoManager: (...a: unknown[]) => mockPhotoManager(...a),
}));
jest.mock('../../../components/PhotoManager', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: MockText } = require('react-native');
  return { PhotoManager: () => <MockText>photo-manager</MockText> };
});

import { EditProfileScreen } from '../EditProfileScreen';
import { ThemeProvider, colorSchemes, type ColorScheme } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

const profile = {
  id: 'p1',
  displayName: 'Sam',
  gender: 'Non-binary',
  bio: 'Climbing and cooking',
  datingMode: 'LONG_TERM',
};

const renderScreen = async (scheme: ColorScheme = 'light') => {
  render(
    <ThemeProvider scheme={scheme}>
      <EditProfileScreen />
    </ThemeProvider>,
  );
  await act(async () => undefined);
};

const colorOf = (node: { props: { style?: unknown } }) =>
  (StyleSheet.flatten(node.props.style as never) as { color?: string }).color;

const yearsAgo = (years: number) => `${new Date().getFullYear() - years}-01-01`;

let alert: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockRoute.mockReturnValue({ params: { mode: 'edit' } });
  mockPhotoManager.mockReturnValue({ photos: [], isBusy: false });
  mockGetMyProfile.mockResolvedValue(profile);
  mockUpdateProfile.mockResolvedValue({});
  mockCreateProfile.mockResolvedValue({});
});
afterEach(() => {
  alert.mockRestore();
  setLocaleForTests(null);
});

describe('EditProfileScreen in edit mode', () => {
  it('loads the profile, saves the same payload and goes back', async () => {
    await renderScreen();
    expect(mockPhotoManager).toHaveBeenCalledWith({ autoLoad: true });
    expect(screen.getByText('Edit profile')).toBeTruthy();
    expect(screen.getByText('photo-manager')).toBeTruthy();
    expect(screen.queryByLabelText('Date of birth')).toBeNull();
    expect(screen.getByLabelText('Display name').props.value).toBe('Sam');

    fireEvent.changeText(screen.getByLabelText('Display name'), '  Sammy  ');
    fireEvent.changeText(screen.getByLabelText('Bio'), '  Hi there ');
    fireEvent.press(screen.getByRole('radio', { name: 'Casual' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    });

    expect(mockUpdateProfile).toHaveBeenCalledWith({
      displayName: 'Sammy',
      gender: 'Non-binary',
      bio: 'Hi there',
      datingMode: 'CASUAL',
    });
    expect(mockCreateProfile).not.toHaveBeenCalled();
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('omits an empty gender from the update', async () => {
    await renderScreen();
    fireEvent.changeText(screen.getByLabelText('Gender'), '   ');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({
      displayName: 'Sam',
      bio: 'Climbing and cooking',
      datingMode: 'LONG_TERM',
    });
  });

  it('alerts and goes back when the profile cannot be loaded', async () => {
    mockGetMyProfile.mockRejectedValue(new Error('offline'));
    await renderScreen();
    expect(alert).toHaveBeenCalledWith('Error', 'Could not load profile. Please try again.');
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('shows the server message when saving fails, a fallback otherwise', async () => {
    mockUpdateProfile.mockRejectedValueOnce({ response: { data: { message: ['a', 'b'] } } });
    await renderScreen();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    });
    expect(alert).toHaveBeenLastCalledWith('Error', 'a\nb');

    mockUpdateProfile.mockRejectedValueOnce(new Error('boom'));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    });
    expect(alert).toHaveBeenLastCalledWith('Error', 'Could not update profile.');
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('refuses a display name that is too short, and clears the message when typing', async () => {
    await renderScreen();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'S');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    });
    expect(screen.getByText('Display name must be at least 2 characters')).toBeTruthy();
    expect(mockUpdateProfile).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByLabelText('Display name'), 'Sa');
    expect(screen.queryByText('Display name must be at least 2 characters')).toBeNull();
  });
});

describe('EditProfileScreen in create mode', () => {
  beforeEach(() => mockRoute.mockReturnValue({ params: undefined }));

  it('does not load a profile or photos and asks for the date of birth', async () => {
    await renderScreen();
    expect(mockGetMyProfile).not.toHaveBeenCalled();
    expect(mockPhotoManager).toHaveBeenCalledWith({ autoLoad: false });
    expect(screen.getAllByText('Create profile').length).toBeGreaterThan(0);
    expect(screen.getByText('Tell us about yourself to start syncing')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Display name'), 'Sam');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Create profile' }));
    });
    expect(screen.getByText('Date of birth is required')).toBeTruthy();
    expect(mockCreateProfile).not.toHaveBeenCalled();
  });

  it('creates the profile with the trimmed payload, then offers photos and leaves on Finish', async () => {
    await renderScreen();
    fireEvent.changeText(screen.getByLabelText('Display name'), ' Sam ');
    fireEvent.changeText(screen.getByLabelText('Date of birth'), ' 1990-05-17 ');
    fireEvent.changeText(screen.getByLabelText('Bio'), '  ');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Create profile' }));
    });
    expect(mockCreateProfile).toHaveBeenCalledWith({
      displayName: 'Sam',
      dateOfBirth: '1990-05-17',
      datingMode: 'OPEN_TO_EITHER',
    });
    expect(mockGoBack).not.toHaveBeenCalled();

    // Photos step: no photo yet, so the button says it can wait
    expect(screen.getByText('Add photos')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: "I'll add photos later" }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('says Finish once a photo exists and blocks leaving while the manager is busy', async () => {
    mockPhotoManager.mockReturnValue({ photos: [{ id: 'ph1' }], isBusy: true });
    await renderScreen();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Sam');
    fireEvent.changeText(screen.getByLabelText('Date of birth'), '1990-05-17');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Create profile' }));
    });
    const finish = screen.getByRole('button', { name: 'Finish' });
    expect(finish.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(finish);
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it.each([
    ['empty', '', 'Date of birth is required'],
    ['malformed', '17-05-1990', 'Use format: YYYY-MM-DD'],
    ['under 18', yearsAgo(10), 'You must be at least 18 years old'],
    ['not a date', '1990-13-45', 'Invalid date'],
  ])('rejects a %s date of birth', async (_name, value, message) => {
    await renderScreen();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Sam');
    fireEvent.changeText(screen.getByLabelText('Date of birth'), value);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Create profile' }));
    });
    expect(screen.getByText(message)).toBeTruthy();
    expect(mockCreateProfile).not.toHaveBeenCalled();
  });

  it('accepts exactly 18 years and shows the create failure message', async () => {
    mockCreateProfile.mockRejectedValueOnce(new Error('boom'));
    await renderScreen();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Sam');
    fireEvent.changeText(screen.getByLabelText('Date of birth'), yearsAgo(18));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Create profile' }));
    });
    expect(mockCreateProfile).toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('Error', 'Could not create profile.');
  });
});

describe('EditProfileScreen themes and language', () => {
  it.each(['light', 'dark'] as const)('renders in the %s scheme', async (scheme) => {
    await renderScreen(scheme);
    const colors = colorSchemes[scheme];
    expect(colorOf(screen.getByText('Edit profile'))).toBe(colors.text);
    expect(colorOf(screen.getByText('Bio', { includeHiddenElements: true }))).toBe(colors.textSecondary);
    expect(screen.getByLabelText('Bio').props.placeholderTextColor).toBe(colors.textMuted);
  });

  it('renders in Dutch', async () => {
    setLocaleForTests('nl');
    await renderScreen();
    expect(screen.getByText('Profiel bewerken')).toBeTruthy();
    expect(screen.getByLabelText('Weergavenaam')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Levenspartner' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Wijzigingen opslaan' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sluiten' })).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Weergavenaam'), 'S');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Wijzigingen opslaan' }));
    });
    expect(screen.getByText('Je weergavenaam moet minimaal 2 tekens bevatten')).toBeTruthy();
  });
});
