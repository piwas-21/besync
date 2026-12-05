import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../../../design';
import { setLocaleForTests } from '../../../../i18n';

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
const mockFocusListeners: (() => void)[] = [];
const mockGetMyProfile = jest.fn();
const mockGetProfile = jest.fn();
const mockUpdateProfile = jest.fn();
const mockToast = { show: jest.fn() };

jest.mock('../../../../utils/pickImage', () => ({ pickImage: jest.fn(async () => null) }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: mockGoBack,
    navigate: mockNavigate,
    addListener: (_event: string, cb: () => void) => {
      mockFocusListeners.push(cb);
      return () => undefined;
    },
  }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('../../../../api', () => ({
  profileApi: {
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
    updateProfile: (...a: unknown[]) => mockUpdateProfile(...a),
  },
}));
jest.mock('../../../../api/photos', () => ({
  MAX_PHOTOS: 6,
  photosApi: { list: jest.fn().mockResolvedValue([]) },
}));
jest.mock('../../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', photoVerified: false }, refreshUser: jest.fn() }),
}));
jest.mock('../../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../../../../design', () => ({
  ...jest.requireActual('../../../../design'),
  useToast: () => mockToast,
}));
jest.mock('../../../photos/grid/PhotoGrid', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: MockText } = require('react-native');
  return { PhotoGrid: () => <MockText>photo-grid</MockText> };
});

import { ProfileEditor } from '../ProfileEditor';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const profile = {
  id: 'p1',
  displayName: 'Sam',
  gender: 'non-binary',
  bio: 'Climbing and\ncooking',
  datingMode: 'LONG_TERM',
  prompts: [
    { id: '1', voiceUrl: null },
    { id: '2', voiceUrl: 'https://cdn/v.m4a' },
  ],
};

const renderEditor = async (props: React.ComponentProps<typeof ProfileEditor> = {}) => {
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <ProfileEditor {...props} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  await act(async () => undefined);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFocusListeners.length = 0;
  setLocaleForTests('en');
  mockGetMyProfile.mockResolvedValue(profile);
  mockUpdateProfile.mockResolvedValue({});
  mockGetProfile.mockReturnValue(new Promise(() => undefined));
});
afterEach(() => setLocaleForTests(null));

describe('ProfileEditor', () => {
  it('shows the header, the Edit and Preview tabs, the photos block and grouped rows', async () => {
    await renderEditor();
    expect(screen.getByText('Edit profile')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Edit' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole('tab', { name: 'Preview' }).props.accessibilityState).toMatchObject({ selected: false });
    expect(screen.getByText('Photos · 0 of 6')).toBeTruthy();
    expect(screen.getByText('Photos with your face first get more likes')).toBeTruthy();
    expect(screen.getByText('photo-grid')).toBeTruthy();

    expect(screen.getByRole('button', { name: 'Name, Sam' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gender, Non-binary' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bio, Climbing and cooking' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Relationship goal, Long-term relationship' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Written prompts, 2 of 3' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Voice prompt, Added' })).toBeTruthy();
  });

  it('has no screen-wide Save button, no free-text gender field and no emoji chips', async () => {
    await renderEditor();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(screen.queryByLabelText('Gender')).toBeNull();
    expect(screen.queryByText(/💍|💜|💙|⚡|🌊|🔮/u)).toBeNull();
  });

  it('shows a muted Add for an empty field', async () => {
    mockGetMyProfile.mockResolvedValue({ ...profile, gender: undefined, bio: '', prompts: [] });
    await renderEditor();
    expect(screen.getByRole('button', { name: 'Gender, Add' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bio, Share a few warm lines about yourself' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Voice prompt, Add' })).toBeTruthy();
  });

  it('choosing a gender saves only that key, at once, and says Saved', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-gender'));
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Woman' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
    expect(mockUpdateProfile).toHaveBeenCalledWith({ gender: 'woman' });
    expect(mockToast.show).toHaveBeenCalledWith({ message: 'Saved.', tone: 'success' });
    expect(screen.getByRole('button', { name: 'Gender, Woman' })).toBeTruthy();
  });

  it('a failed gender save puts the old value back and shows an error toast', async () => {
    mockUpdateProfile.mockRejectedValueOnce(new Error('500'));
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-gender'));
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Woman' }));
    });
    expect(screen.getByRole('button', { name: 'Gender, Non-binary' })).toBeTruthy();
    expect(mockToast.show).toHaveBeenCalledWith({
      message: 'Could not save that. Please try again.',
      tone: 'error',
      action: { label: 'Try again', onPress: expect.any(Function) },
    });
  });

  it('an unknown stored gender shows humanized and stays selected in the picker', async () => {
    mockGetMyProfile.mockResolvedValue({ ...profile, gender: 'Genderfluid' });
    await renderEditor();
    expect(screen.getByRole('button', { name: 'Gender, Genderfluid' })).toBeTruthy();
    fireEvent.press(screen.getByTestId('row-gender'));
    expect(screen.getByRole('radio', { name: 'Genderfluid' }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it('choosing the intention saves datingMode only', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-intention'));
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: /Fun, casual dates/ }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ datingMode: 'CASUAL' });
    expect(screen.getByRole('button', { name: 'Relationship goal, Fun, casual dates' })).toBeTruthy();
  });

  it('the name sheet saves the name key and closes with a Saved toast', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-name'));
    fireEvent.changeText(screen.getByLabelText('Display name'), ' Sammy ');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ displayName: 'Sammy' });
    expect(mockToast.show).toHaveBeenCalledWith({ message: 'Saved.', tone: 'success' });
    expect(screen.getByRole('button', { name: 'Name, Sammy' })).toBeTruthy();
  });

  it('the bio opens a full-screen editor that saves the bio key', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-bio'));
    expect(screen.getByText('What would a good first date with you look like?')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Bio'), 'New bio');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ bio: 'New bio' });
  });

  it('prompt rows open the prompts screen and the counts reload when the editor regains focus', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-written-prompts'));
    expect(mockNavigate).toHaveBeenCalledWith('EditPrompts');
    mockGetMyProfile.mockResolvedValue({ ...profile, prompts: [{ id: '1', voiceUrl: null }] });
    await act(async () => {
      mockFocusListeners.forEach((cb) => cb());
    });
    expect(screen.getByRole('button', { name: 'Written prompts, 1 of 3' })).toBeTruthy();
  });

  it('switching tabs keeps the photos block mounted and hides the Edit content behind Preview', async () => {
    await renderEditor();
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Preview' }));
    });
    expect(screen.getByText('This is how others see your profile')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Edit' }));
    });
    expect(screen.queryByText('This is how others see your profile')).toBeNull();
    expect(screen.getByText('photo-grid')).toBeTruthy();
  });

  it('Close leaves the editor', async () => {
    await renderEditor();
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('a profile that cannot be loaded offers Try again, photos stay usable', async () => {
    mockGetMyProfile.mockRejectedValueOnce(new Error('offline'));
    await renderEditor();
    expect(screen.getByText('Could not load profile. Please try again.')).toBeTruthy();
    expect(screen.getByText('photo-grid')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(screen.getByRole('button', { name: 'Name, Sam' })).toBeTruthy();
  });

  it('renders in Dutch', async () => {
    setLocaleForTests('nl');
    await renderEditor();
    expect(screen.getByText('Profiel bewerken')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Voorbeeld' })).toBeTruthy();
    expect(screen.getByText("Foto's · 0 van 6")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Naam, Sam' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gender, Non-binair' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Geschreven prompts, 2 van 3' })).toBeTruthy();
  });
});
