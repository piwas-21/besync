import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockGoBack = jest.fn();
const mockRoute = jest.fn();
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
jest.mock('../../../features/editProfile/editor/ProfileEditor', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: MockText } = require('react-native');
  return { ProfileEditor: () => <MockText>profile-editor</MockText> };
});

import { EditProfileScreen } from '../EditProfileScreen';
import { ThemeProvider, colorSchemes, type ColorScheme } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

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
  mockRoute.mockReturnValue({ params: undefined });
  mockPhotoManager.mockReturnValue({ photos: [], isBusy: false });
  mockCreateProfile.mockResolvedValue({});
});
afterEach(() => {
  alert.mockRestore();
  setLocaleForTests(null);
});

describe('EditProfileScreen router', () => {
  it('shows the profile editor in edit mode and never starts the create flow', async () => {
    mockRoute.mockReturnValue({ params: { mode: 'edit' } });
    await renderScreen();
    expect(screen.getByText('profile-editor')).toBeTruthy();
    expect(mockPhotoManager).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Date of birth')).toBeNull();
  });

  it('shows the create flow without a mode', async () => {
    await renderScreen();
    expect(screen.queryByText('profile-editor')).toBeNull();
    expect(screen.getByLabelText('Date of birth')).toBeTruthy();
  });
});

describe('EditProfileScreen in create mode', () => {
  it('does not load photos yet and asks for the date of birth', async () => {
    await renderScreen();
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

  it('offers gender as a radio list and the intention as a list with descriptions, not chips', async () => {
    await renderScreen();
    expect(screen.queryByLabelText('Gender')).toBeNull();
    for (const label of ['Man', 'Woman', 'Non-binary', 'Prefer not to say']) {
      expect(screen.getByRole('radio', { name: label })).toBeTruthy();
    }
    expect(screen.getAllByRole('radio')).toHaveLength(4 + 6);
    expect(screen.getByText('Ready for your forever person')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Long-term, open to short/ }).props.accessibilityState).toMatchObject({
      checked: true,
    });
  });

  it('creates the profile with the trimmed payload, then offers photos and leaves on Finish', async () => {
    await renderScreen();
    fireEvent.changeText(screen.getByLabelText('Display name'), ' Sam ');
    fireEvent.changeText(screen.getByLabelText('Date of birth'), ' 1990-05-17 ');
    fireEvent.changeText(screen.getByLabelText('Bio'), '  ');
    fireEvent.press(screen.getByRole('radio', { name: 'Non-binary' }));
    fireEvent.press(screen.getByRole('radio', { name: /Fun, casual dates/ }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Create profile' }));
    });
    expect(mockCreateProfile).toHaveBeenCalledWith({
      displayName: 'Sam',
      dateOfBirth: '1990-05-17',
      gender: 'non-binary',
      datingMode: 'CASUAL',
    });
    expect(mockGoBack).not.toHaveBeenCalled();

    // Photos step: no photo yet, so the button says it can wait
    expect(screen.getByText('Add photos')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: "I'll add photos later" }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('omits gender when none was chosen', async () => {
    await renderScreen();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Sam');
    fireEvent.changeText(screen.getByLabelText('Date of birth'), '1990-05-17');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Create profile' }));
    });
    expect(mockCreateProfile).toHaveBeenCalledWith({
      displayName: 'Sam',
      dateOfBirth: '1990-05-17',
      datingMode: 'OPEN_TO_EITHER',
    });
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

  it('refuses a display name that is too short, and clears the message when typing', async () => {
    await renderScreen();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'S');
    fireEvent.changeText(screen.getByLabelText('Date of birth'), '1990-05-17');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Create profile' }));
    });
    expect(screen.getByText('Display name must be at least 2 characters')).toBeTruthy();
    expect(mockCreateProfile).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Sa');
    expect(screen.queryByText('Display name must be at least 2 characters')).toBeNull();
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

  it('accepts exactly 18 years and shows the server message, or a fallback, when creating fails', async () => {
    mockCreateProfile.mockRejectedValueOnce(new Error('boom'));
    await renderScreen();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Sam');
    fireEvent.changeText(screen.getByLabelText('Date of birth'), yearsAgo(18));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Create profile' }));
    });
    expect(mockCreateProfile).toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('Error', 'Could not create profile.');

    mockCreateProfile.mockRejectedValueOnce({ response: { data: { message: ['a', 'b'] } } });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Create profile' }));
    });
    expect(alert).toHaveBeenLastCalledWith('Error', 'a\nb');
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('Close leaves the screen', async () => {
    await renderScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});

describe('EditProfileScreen create form themes and language', () => {
  it.each(['light', 'dark'] as const)('renders in the %s scheme', async (scheme) => {
    await renderScreen(scheme);
    const colors = colorSchemes[scheme];
    expect(colorOf(screen.getAllByText('Create profile')[0])).toBe(colors.text);
    expect(screen.getByLabelText('Bio').props.placeholderTextColor).toBe(colors.textMuted);
  });

  it('renders in Dutch', async () => {
    setLocaleForTests('nl');
    await renderScreen();
    expect(screen.getAllByText('Profiel maken').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Weergavenaam')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Vrouw' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sluiten' })).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Weergavenaam'), 'S');
    fireEvent.changeText(screen.getByLabelText('Geboortedatum'), '1990-05-17');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Profiel maken' }));
    });
    expect(screen.getByText('Je weergavenaam moet minimaal 2 tekens bevatten')).toBeTruthy();
  });
});
