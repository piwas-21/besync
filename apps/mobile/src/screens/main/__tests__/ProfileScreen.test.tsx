import React from 'react';
import { Alert, type AlertButton } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockNavigate = jest.fn();
const mockGetMyProfile = jest.fn();
const mockLogout = jest.fn();
const mockUser = jest.fn();

jest.mock('@react-navigation/native', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    // Runs on mount like a focused screen.
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../api/profile', () => ({
  profileApi: { getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a) },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser(), logout: mockLogout }),
}));

import { ToastProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import { ProfileScreen } from '../ProfileScreen';

const profile = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  userId: 'me',
  displayName: 'Sam',
  age: 31,
  gender: 'Non-binary',
  bio: 'Climbing, cooking, long walks.',
  datingMode: 'LONG_TERM',
  karmaScore: 0,
  photos: [],
  prompts: [],
  createdAt: '',
  updatedAt: '',
  ...over,
});

const renderProfile = async () => {
  render(
    <ToastProvider>
      <ProfileScreen />
    </ToastProvider>,
  );
  await act(async () => {
    await Promise.resolve();
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockGetMyProfile.mockResolvedValue(profile());
  mockUser.mockReturnValue({
    id: 'me',
    email: 'sam@example.com',
    emailVerified: true,
    phoneVerified: false,
    photoVerified: true,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  setLocaleForTests(null);
});

describe('ProfileScreen with a profile', () => {
  it('shows the name, age and bio', async () => {
    await renderProfile();
    expect(await screen.findByText('Sam')).toBeTruthy();
    expect(screen.getByText('31 years old')).toBeTruthy();
    expect(screen.getByText('Climbing, cooking, long walks.')).toBeTruthy();
  });

  it('shows what is verified and what is not, in words', async () => {
    await renderProfile();
    await screen.findByText('Sam');
    expect(screen.getByLabelText('Email verified')).toBeTruthy();
    expect(screen.getByLabelText('Phone not verified')).toBeTruthy();
    expect(screen.getByLabelText('Selfie verified')).toBeTruthy();
  });

  it('counts a soul-ID verification as a verified selfie', async () => {
    mockUser.mockReturnValue({ id: 'me', email: 'a@b.c', emailVerified: false, soulIdVerified: true });
    await renderProfile();
    await screen.findByText('Sam');
    expect(screen.getByLabelText('Selfie verified')).toBeTruthy();
    expect(screen.getByLabelText('Email not verified')).toBeTruthy();
  });

  it.each([
    ['Edit profile', 'EditProfile', { mode: 'edit' }],
    ['My prompts', 'EditPrompts', undefined],
    ['Sync Signals', 'SyncSignals', undefined],
    ['Premium', 'Premium', undefined],
    ['Verification', 'Verification', undefined],
    ['The Vault', 'Vault', undefined],
    ['Settings', 'Settings', undefined],
  ])('the "%s" row opens %s', async (label, route, params) => {
    await renderProfile();
    fireEvent.press(await screen.findByRole('button', { name: label }));
    if (params) expect(mockNavigate).toHaveBeenCalledWith(route, params);
    else expect(mockNavigate).toHaveBeenCalledWith(route);
  });

  it('no longer has a "People who liked you" row (the Likes tab replaced it)', async () => {
    await renderProfile();
    await screen.findByText('Sam');
    expect(screen.queryByRole('button', { name: 'People who liked you' })).toBeNull();
  });

  it('has a help button that opens Help & safety', async () => {
    await renderProfile();
    fireEvent.press(await screen.findByRole('button', { name: 'Help and safety' }));
    expect(mockNavigate).toHaveBeenCalledWith('HelpSafety');
  });

  // The confirm is the same native Alert as in Settings: returns its buttons so a test can press one.
  const pressSignOut = async (): Promise<AlertButton[]> => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await act(async () => {
      fireEvent.press(await screen.findByRole('button', { name: 'Sign out' }));
    });
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]![0]).toBe('Sign Out');
    return alert.mock.calls[0]![2] as AlertButton[];
  };

  it('asks before signing out and does nothing until confirmed', async () => {
    await renderProfile();
    const buttons = await pressSignOut();
    expect(mockLogout).not.toHaveBeenCalled();
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ['Cancel', 'cancel'],
      ['Sign Out', 'destructive'],
    ]);
  });

  it('cancelling the sign-out confirm keeps the user signed in', async () => {
    await renderProfile();
    const buttons = await pressSignOut();
    await act(async () => buttons[0]!.onPress?.());
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('signs out once the confirm is accepted', async () => {
    mockLogout.mockResolvedValue(undefined);
    await renderProfile();
    const buttons = await pressSignOut();
    await act(async () => buttons[1]!.onPress?.());
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it('shows a toast when signing out fails', async () => {
    mockLogout.mockRejectedValue(new Error('offline'));
    await renderProfile();
    const buttons = await pressSignOut();
    await act(async () => buttons[1]!.onPress?.());
    expect(await screen.findByText('We could not sign you out. Please try again.')).toBeTruthy();
  });
});

describe('ProfileScreen without a profile', () => {
  it('offers to create one in Onboarding (404)', async () => {
    mockGetMyProfile.mockRejectedValue({ response: { status: 404 } });
    await renderProfile();
    fireEvent.press(await screen.findByRole('button', { name: 'Create profile' }));
    expect(mockNavigate).toHaveBeenCalledWith('Onboarding');
    expect(mockNavigate).not.toHaveBeenCalledWith('EditProfile', expect.anything());
    // The account stays reachable.
    expect(screen.getByText('sam@example.com')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Help and safety' })).toBeTruthy();
  });

  it('offers a retry, not "create a profile", when loading failed for another reason', async () => {
    mockGetMyProfile.mockRejectedValueOnce({ response: { status: 500 } });
    await renderProfile();
    expect(await screen.findByText("Couldn't load your profile")).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Create profile' })).toBeNull();

    mockGetMyProfile.mockResolvedValue(profile());
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(await screen.findByText('Sam')).toBeTruthy();
    expect(mockGetMyProfile).toHaveBeenCalledTimes(2);
  });
});

describe('ProfileScreen in Dutch', () => {
  it('uses Dutch labels', async () => {
    setLocaleForTests('nl');
    await renderProfile();
    expect(await screen.findByRole('button', { name: 'Premium' })).toBeTruthy();
    expect(screen.getByLabelText('E-mail geverifieerd')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hulp en veiligheid' })).toBeTruthy();
  });
});
