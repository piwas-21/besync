import React from 'react';
import { Alert, StyleSheet, type AlertButton } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

const mockNavigate = jest.fn();
const mockGetMyProfile = jest.fn();
const mockGetRemaining = jest.fn();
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
  useSafeAreaInsets: () => ({ top: 47, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../api/profile', () => ({
  profileApi: { getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a) },
}));
jest.mock('../../../api/syncSignal', () => ({
  syncSignalApi: { getRemaining: (...a: unknown[]) => mockGetRemaining(...a) },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser(), logout: mockLogout }),
}));
const mockStore = new Map<string, string>();
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
    deleteItem: jest.fn(async (key: string) => {
      mockStore.delete(key);
    }),
  },
}));

import { ToastProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import { publishLikeAllowance } from '../../../features/profile/likeAllowance';
import { ProfileScreen } from '../ProfileScreen';

const completeness = (score: number, missing: string[] = []) => ({
  score,
  items: ['photos', 'familyPlans', 'interests'].map((key) => ({
    key,
    done: !missing.includes(key),
    weight: 5,
    keyField: key !== 'photos',
  })),
});

const profile = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  userId: 'me',
  displayName: 'Sam',
  age: 31,
  gender: 'non-binary',
  bio: 'Climbing, cooking, long walks.',
  datingMode: 'LONG_TERM',
  karmaScore: 0,
  photos: [],
  prompts: [],
  createdAt: '',
  updatedAt: '',
  completeness: completeness(65, ['familyPlans']),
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
  mockStore.clear();
  setLocaleForTests('en');
  publishLikeAllowance(null);
  mockGetMyProfile.mockResolvedValue(profile());
  mockGetRemaining.mockResolvedValue({ remaining: 1, dailyLimit: 1, isPremium: false });
  mockUser.mockReturnValue({
    id: 'me',
    email: 'sam@example.com',
    emailVerified: true,
    phoneVerified: false,
    photoVerified: false,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  setLocaleForTests(null);
});

describe('Profile tab header', () => {
  it('has the tab title on the left in the same style as the other tabs, below the status bar', async () => {
    await renderProfile();
    const title = await screen.findByRole('header', { name: 'Profile' });
    expect(StyleSheet.flatten(title.props.style)).toMatchObject({ fontSize: 28, lineHeight: 34 });
    expect(StyleSheet.flatten(screen.getByTestId('profile-header').props.style)).toMatchObject({
      paddingTop: 47,
      paddingHorizontal: 20,
    });
  });

  it('has help and settings as 44pt icon buttons on the right', async () => {
    await renderProfile();
    for (const [name, testID] of [
      ['Help and safety', 'profile-help'],
      ['Settings', 'profile-settings'],
    ] as const) {
      const button = await screen.findByRole('button', { name });
      expect(button.props.testID).toBe(testID);
      expect(StyleSheet.flatten(button.props.style)).toMatchObject({ width: 44, height: 44 });
    }
    fireEvent.press(screen.getByRole('button', { name: 'Help and safety' }));
    expect(mockNavigate).toHaveBeenCalledWith('HelpSafety');
    fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
    expect(mockNavigate).toHaveBeenCalledWith('Settings');
  });

  it('keeps the header (and the account) when there is no profile', async () => {
    mockGetMyProfile.mockRejectedValue({ response: { status: 404 } });
    await renderProfile();
    expect(await screen.findByRole('header', { name: 'Profile' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
  });
});

describe('Profile tab identity card', () => {
  it('shows the name, then "31 years old · Non-binary" with the gender capitalised', async () => {
    await renderProfile();
    expect(await screen.findByText('Sam')).toBeTruthy();
    expect(screen.getByText('31 years old · Non-binary')).toBeTruthy();
  });

  it.each([
    ['man', '31 years old · Man'],
    ['woman', '31 years old · Woman'],
    ['Man', '31 years old · Man'],
  ])('writes the gender "%s" as a person reads it', async (gender, meta) => {
    mockGetMyProfile.mockResolvedValue(profile({ gender }));
    await renderProfile();
    expect(await screen.findByText(meta)).toBeTruthy();
  });

  it('leaves the gender out when it is not set or the person prefers not to say', async () => {
    mockGetMyProfile.mockResolvedValue(profile({ gender: undefined }));
    await renderProfile();
    expect(await screen.findByText('31 years old')).toBeTruthy();
  });

  it('does not show "prefer not to say" as a gender', async () => {
    mockGetMyProfile.mockResolvedValue(profile({ gender: 'prefer-not-to-say' }));
    await renderProfile();
    expect(await screen.findByText('31 years old')).toBeTruthy();
    expect(screen.queryByText(/prefer/i)).toBeNull();
  });

  it('draws the completeness ring with its percent badge around the avatar', async () => {
    await renderProfile();
    expect(await screen.findByLabelText('Profile 65% complete')).toBeTruthy();
    expect(screen.getByText('65%')).toBeTruthy();
  });

  it('does not repeat the bio here: this tab is a hub, the bio lives in the editor', async () => {
    await renderProfile();
    await screen.findByText('Sam');
    expect(screen.queryByText('Climbing, cooking, long walks.')).toBeNull();
  });

  it('offers "Complete profile" under 100 percent, and that opens the checklist', async () => {
    await renderProfile();
    fireEvent.press(await screen.findByRole('button', { name: 'Complete profile' }));
    expect(mockNavigate).toHaveBeenCalledWith('ProfileCompleteness');
  });

  it('offers "Edit profile" instead at 100 percent, once, and that opens the editor', async () => {
    mockGetMyProfile.mockResolvedValue(profile({ completeness: completeness(100) }));
    await renderProfile();
    expect(screen.queryByRole('button', { name: 'Complete profile' })).toBeNull();
    const edit = await screen.findAllByRole('button', { name: 'Edit profile' });
    expect(edit).toHaveLength(1);
    fireEvent.press(edit[0]!);
    expect(mockNavigate).toHaveBeenCalledWith('EditProfile', { mode: 'edit' });
  });

  it('lists Edit profile in the menu while the chip says Complete profile', async () => {
    await renderProfile();
    await screen.findByText('Sam');
    expect(screen.getAllByRole('button', { name: 'Edit profile' })).toHaveLength(1);
  });
});

describe('Profile tab verification', () => {
  it('is one "Get verified" row with its benefit, not three status chips', async () => {
    await renderProfile();
    const row = await screen.findByRole('button', { name: 'Get verified' });
    expect(within(row).getByText('A quick selfie shows people you are real.')).toBeTruthy();
    expect(screen.queryByText(/not verified/i)).toBeNull();
    expect(screen.queryByTestId('verification-badges')).toBeNull();
    fireEvent.press(row);
    expect(mockNavigate).toHaveBeenCalledWith('Verification');
  });

  it('is the seal and "Verified" once the selfie is confirmed, with no "Get verified"', async () => {
    mockUser.mockReturnValue({ id: 'me', email: 'a@b.c', photoVerified: true });
    await renderProfile();
    const row = await screen.findByRole('button', { name: 'Verified' });
    expect(within(row).getByTestId('icon-verified', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText('Get verified')).toBeNull();
    fireEvent.press(row);
    expect(mockNavigate).toHaveBeenCalledWith('Verification');
  });

  it('counts a soul-ID verification as verified', async () => {
    mockUser.mockReturnValue({ id: 'me', email: 'a@b.c', soulIdVerified: true });
    await renderProfile();
    expect(await screen.findByRole('button', { name: 'Verified' })).toBeTruthy();
  });

  it('has no separate Verification menu row any more', async () => {
    await renderProfile();
    await screen.findByText('Sam');
    expect(screen.queryByRole('button', { name: 'Verification' })).toBeNull();
  });
});

describe('Profile tab daily counters', () => {
  it('shows likes left and Sync Signals left as two equal cards', async () => {
    publishLikeAllowance({ userId: 'me', remaining: 9, limit: 10 });
    mockGetRemaining.mockResolvedValue({ remaining: 1, dailyLimit: 1, isPremium: false });
    await renderProfile();
    const likes = await screen.findByLabelText('Likes left today: 9 of 10');
    const signals = await screen.findByLabelText('Sync Signals left today: 1 of 1');
    expect(within(likes).getByText('9/10')).toBeTruthy();
    expect(within(likes).getByText('Likes left today')).toBeTruthy();
    expect(within(signals).getByText('1/1')).toBeTruthy();
    expect(StyleSheet.flatten(likes.props.style).flex).toBe(1);
    expect(StyleSheet.flatten(signals.props.style).flex).toBe(1);
    expect(within(likes).getByTestId('icon-heart', { includeHiddenElements: true })).toBeTruthy();
    expect(within(signals).getByTestId('icon-syncSignal', { includeHiddenElements: true })).toBeTruthy();
  });

  it('shows a dash, never a guess, when a number is not known', async () => {
    mockGetRemaining.mockRejectedValue(new Error('offline'));
    await renderProfile();
    expect(await screen.findByLabelText('Likes left today: not available')).toBeTruthy();
    expect(screen.getByLabelText('Sync Signals left today: not available')).toBeTruthy();
    expect(screen.getAllByText('–')).toHaveLength(2);
  });

  it('ignores the allowance another account left behind', async () => {
    publishLikeAllowance({ userId: 'someone-else', remaining: 3, limit: 10 });
    await renderProfile();
    expect(await screen.findByLabelText('Likes left today: not available')).toBeTruthy();
  });

  it('follows Discover: the likes left update when Discover learns a new number', async () => {
    publishLikeAllowance({ userId: 'me', remaining: 9, limit: 10 });
    await renderProfile();
    await screen.findByLabelText('Likes left today: 9 of 10');
    act(() => publishLikeAllowance({ userId: 'me', remaining: 8, limit: 10 }));
    expect(screen.getByLabelText('Likes left today: 8 of 10')).toBeTruthy();
  });
});

describe('Profile tab nudge', () => {
  it('shows at most one compact completeness card, here and not in Discover', async () => {
    await renderProfile();
    const nudge = await screen.findByTestId('completeness-nudge');
    expect(within(nudge).getByText(/family plans/i)).toBeTruthy();
    expect(screen.getAllByTestId('completeness-nudge')).toHaveLength(1);
    fireEvent.press(within(nudge).getByRole('button', { name: 'Add' }));
    expect(mockNavigate).toHaveBeenCalledWith('EditProfile', { mode: 'edit', focus: 'familyPlans' });
  });

  it('can be put off with Not now', async () => {
    await renderProfile();
    const nudge = await screen.findByTestId('completeness-nudge');
    await act(async () => {
      fireEvent.press(within(nudge).getByRole('button', { name: 'Not now' }));
    });
    expect(screen.queryByTestId('completeness-nudge')).toBeNull();
  });

  it('is absent when nothing key is missing', async () => {
    mockGetMyProfile.mockResolvedValue(profile({ completeness: completeness(100) }));
    await renderProfile();
    await screen.findByText('Sam');
    expect(screen.queryByTestId('completeness-nudge')).toBeNull();
  });
});

describe('Profile tab menu', () => {
  it.each([
    ['Edit profile', 'EditProfile', { mode: 'edit' }],
    ['My prompts', 'EditPrompts', undefined],
    ['Sync Signals', 'SyncSignals', undefined],
    ['Premium', 'Premium', undefined],
  ])('the "%s" row opens %s', async (label, route, params) => {
    await renderProfile();
    fireEvent.press(await screen.findByRole('button', { name: label }));
    if (params) expect(mockNavigate).toHaveBeenCalledWith(route, params);
    else expect(mockNavigate).toHaveBeenCalledWith(route);
  });

  it('groups the rows in two cards, each row 56pt, with a hairline between rows', async () => {
    await renderProfile();
    const menu = await screen.findByTestId('profile-menu');
    const rows = within(menu).getAllByRole('button');
    expect(rows).toHaveLength(4);
    for (const row of rows) expect(StyleSheet.flatten(row.props.style).minHeight).toBe(56);
    // Two groups: three rows, then Premium alone (no Vault row any more, T-222).
    expect(menu.children).toHaveLength(2);
    const dividers = rows.filter((row) => StyleSheet.flatten(row.props.style).borderTopWidth === 1);
    expect(dividers).toHaveLength(2);
  });

  it('has no Settings or Verification row (they are in the header and above)', async () => {
    await renderProfile();
    const menu = await screen.findByTestId('profile-menu');
    expect(within(menu).queryByRole('button', { name: 'Settings' })).toBeNull();
    expect(within(menu).queryByRole('button', { name: 'Verification' })).toBeNull();
  });

  it('no longer has a "People who liked you" row (the Likes tab replaced it)', async () => {
    await renderProfile();
    await screen.findByText('Sam');
    expect(screen.queryByRole('button', { name: 'People who liked you' })).toBeNull();
  });
});

describe('Profile tab sign out', () => {
  // The confirm is the same native Alert as in Settings: returns its buttons so a test can press one.
  const pressSignOut = async (): Promise<AlertButton[]> => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await act(async () => {
      fireEvent.press(await screen.findByRole('button', { name: 'Sign out' }));
    });
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]![0]).toBe('Sign out');
    return alert.mock.calls[0]![2] as AlertButton[];
  };

  it('is the last thing on the screen, as quiet text', async () => {
    await renderProfile();
    const out = await screen.findByRole('button', { name: 'Sign out' });
    expect(StyleSheet.flatten(out.props.style).backgroundColor).toBe('transparent');
    const json = JSON.stringify(screen.toJSON());
    expect(json.indexOf('profile-menu')).toBeLessThan(json.lastIndexOf('Sign out'));
  });

  it('asks before signing out and does nothing until confirmed', async () => {
    await renderProfile();
    const buttons = await pressSignOut();
    expect(mockLogout).not.toHaveBeenCalled();
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ['Cancel', 'cancel'],
      ['Sign out', 'destructive'],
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
    mockGetMyProfile.mockResolvedValue(profile({ gender: 'man' }));
    await renderProfile();
    expect(await screen.findByRole('button', { name: 'Premium' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hulp en veiligheid' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Instellingen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Laat je verifiëren' })).toBeTruthy();
    expect(screen.getByText('31 jaar oud · Man')).toBeTruthy();
    expect(screen.getByLabelText(/^Resterende likes vandaag/)).toBeTruthy();
  });
});
