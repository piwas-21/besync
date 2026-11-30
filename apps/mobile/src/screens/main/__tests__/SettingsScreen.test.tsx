import React from 'react';
import { Alert, Share } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockNavigate = jest.fn();
const mockPauseGet = jest.fn();
const mockPauseSet = jest.fn();
const mockPassPause = jest.fn();
const mockPassResume = jest.fn();
const mockLogout = jest.fn();
const mockEnablePush = jest.fn();
const mockSetPreference = jest.fn();
const mockSetGranted = jest.fn();
const mockGetPersonalData = jest.fn();
const mockPush = jest.fn();
const mockPrefs = jest.fn();
const mockConsent = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../api/profilePause', () => ({
  profilePauseApi: {
    get: (...a: unknown[]) => mockPauseGet(...a),
    set: (...a: unknown[]) => mockPauseSet(...a),
  },
}));
jest.mock('../../../api/subscription', () => ({
  subscriptionApi: {
    pause: (...a: unknown[]) => mockPassPause(...a),
    resume: (...a: unknown[]) => mockPassResume(...a),
  },
}));
jest.mock('../../../api/gdpr', () => ({
  gdprApi: { getPersonalData: (...a: unknown[]) => mockGetPersonalData(...a) },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me' }, logout: mockLogout }),
}));
jest.mock('../../../hooks/useNotifications', () => ({ useNotifications: () => mockPush() }));
jest.mock('../../../hooks/useNotificationPreferences', () => ({
  useNotificationPreferences: () => mockPrefs(),
}));
jest.mock('../../../hooks/useAnalyticsConsent', () => ({ useAnalyticsConsent: () => mockConsent() }));
jest.mock('../../../components/DeleteAccountModal', () => ({
  DeleteAccountModal: ({ visible }: { visible: boolean }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return visible ? <Text>delete-modal-open</Text> : null;
  },
}));

import { ToastProvider } from '../../../design';
import { ProfilePauseProvider } from '../../../contexts/ProfilePauseContext';
import { setLocaleForTests } from '../../../i18n';
import { SettingsScreen } from '../SettingsScreen';

const state = (paused: boolean) => ({ paused, pausedAt: paused ? '2026-11-29T10:00:00.000Z' : null });

/** Renders and lets the first reads (pause state, consent) settle, so no update lands outside act. */
const renderSettings = async () => {
  render(
    <ProfilePauseProvider enabled>
      <ToastProvider>
        <SettingsScreen />
      </ToastProvider>
    </ProfilePauseProvider>,
  );
  await act(async () => {
    await Promise.resolve();
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockPauseGet.mockResolvedValue(state(false));
  mockPauseSet.mockImplementation((paused: boolean) => Promise.resolve(state(paused)));
  mockPush.mockReturnValue({ isSupported: true, permission: 'granted', enable: mockEnablePush });
  mockPrefs.mockReturnValue({
    preferences: { newMatch: true, newMessage: false },
    isLoading: false,
    hasError: false,
    setPreference: mockSetPreference,
  });
  mockSetPreference.mockResolvedValue(true);
  mockConsent.mockReturnValue({
    available: true,
    loaded: true,
    answered: true,
    granted: false,
    saving: false,
    setGranted: mockSetGranted,
  });
  mockSetGranted.mockResolvedValue(true);
  mockGetPersonalData.mockResolvedValue({ hello: 'world' });
});

afterEach(() => setLocaleForTests(null));

describe('Settings: hide me from new people', () => {
  it('turns the pause on, shows the paused state, and says existing chats continue', async () => {
    await renderSettings();
    const toggle = await screen.findByRole('switch', { name: 'Hide me from new people' });
    expect(screen.getByText(/Chats you already have continue as normal/)).toBeTruthy();
    await act(async () => {
      fireEvent(toggle, 'valueChange', true);
    });
    expect(mockPauseSet).toHaveBeenCalledWith(true);
    expect(screen.getByRole('switch', { name: 'Hide me from new people' }).props.value).toBe(true);
    expect(screen.getByText('Your profile is hidden from new people.')).toBeTruthy();
    expect(mockPassPause).not.toHaveBeenCalled();
    expect(mockPassResume).not.toHaveBeenCalled();
  });

  it('rolls back and shows an error toast when saving fails', async () => {
    mockPauseSet.mockRejectedValue(new Error('offline'));
    await renderSettings();
    const toggle = await screen.findByRole('switch', { name: 'Hide me from new people' });
    await act(async () => {
      fireEvent(toggle, 'valueChange', true);
    });
    expect(screen.getByRole('switch', { name: 'Hide me from new people' }).props.value).toBe(false);
    expect(await screen.findByText("Couldn't change this. Please try again.")).toBeTruthy();
  });

  it('does not draw the switch as off while the pause state is unknown', async () => {
    mockPauseGet.mockReturnValue(new Promise(() => undefined));
    await renderSettings();
    expect(screen.queryByRole('switch', { name: 'Hide me from new people' })).toBeNull();
    expect(screen.getByTestId('pause-loading')).toBeTruthy();
  });

  it('does not draw the switch as off when the first read failed, and keeps the rest of Settings usable', async () => {
    mockPauseGet.mockRejectedValue(new Error('offline'));
    await renderSettings();
    expect(await screen.findByText("We couldn't check this right now.")).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'Hide me from new people' })).toBeNull();
    expect(screen.getByRole('switch', { name: 'Push notifications' })).toBeTruthy();
  });
});

describe('Settings: every existing row is still there', () => {
  it('has the notification rows, with their current values', async () => {
    await renderSettings();
    expect(screen.getByRole('switch', { name: 'Push notifications' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('switch', { name: 'New match alerts' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('switch', { name: 'Message alerts' }).props.accessibilityState.checked).toBe(false);
  });

  it.each([
    ['Passes', 'Premium'],
    ['Verification', 'Verification'],
    ['Blocked users', 'BlockedUsers'],
    ['Privacy policy', 'Privacy'],
    ['Terms of service', 'Terms'],
  ])('%s opens %s', async (label, route) => {
    await renderSettings();
    fireEvent.press(screen.getByRole('button', { name: label }));
    expect(mockNavigate).toHaveBeenCalledWith(route);
  });

  it('has the analytics consent, export, sign out and delete rows', async () => {
    await renderSettings();
    expect(screen.getByRole('switch', { name: 'Share anonymous usage stats' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Export my data' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeTruthy();
  });

  it('hides the analytics row when analytics is not available in this build', async () => {
    mockConsent.mockReturnValue({ available: false, loaded: false, answered: false, granted: false, saving: false });
    await renderSettings();
    expect(screen.queryByRole('switch', { name: 'Share anonymous usage stats' })).toBeNull();
  });
});

describe('Settings: behaviour of the existing rows', () => {
  it('saves a notification preference', async () => {
    await renderSettings();
    await act(async () => {
      fireEvent.press(screen.getByRole('switch', { name: 'Message alerts' }));
    });
    expect(mockSetPreference).toHaveBeenCalledWith('newMessage', true);
  });

  it('shows a toast, not an Alert, when a notification preference cannot be saved', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockSetPreference.mockResolvedValue(false);
    await renderSettings();
    await act(async () => {
      fireEvent.press(screen.getByRole('switch', { name: 'New match alerts' }));
    });
    expect(await screen.findByText('Could not save your notification setting. Please try again.')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
  });

  it('asks before pointing to the phone settings to turn push off (a confirm stays an Alert)', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderSettings();
    fireEvent.press(screen.getByRole('switch', { name: 'Push notifications' }));
    expect(alert).toHaveBeenCalledWith('Turn off notifications', expect.any(String), expect.any(Array));
  });

  it('turns push on through the hook', async () => {
    mockPush.mockReturnValue({ isSupported: true, permission: 'undetermined', enable: mockEnablePush });
    await renderSettings();
    fireEvent.press(screen.getByRole('switch', { name: 'Push notifications' }));
    expect(mockEnablePush).toHaveBeenCalledTimes(1);
  });

  it('sets the analytics consent', async () => {
    await renderSettings();
    await act(async () => {
      fireEvent.press(screen.getByRole('switch', { name: 'Share anonymous usage stats' }));
    });
    expect(mockSetGranted).toHaveBeenCalledWith(true);
  });

  it('shows a toast when the analytics choice cannot be saved', async () => {
    mockSetGranted.mockResolvedValue(false);
    await renderSettings();
    await act(async () => {
      fireEvent.press(screen.getByRole('switch', { name: 'Share anonymous usage stats' }));
    });
    expect(await screen.findByText('Could not save your choice. Analytics stays off.')).toBeTruthy();
  });

  it('exports the data behind a share-or-close confirm', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await renderSettings();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Export my data' }));
    });
    expect(mockGetPersonalData).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith('Your data', expect.stringContaining('characters of JSON'), expect.any(Array));
    const buttons = alert.mock.calls[0]![2]!;
    buttons.find((b) => b.text === 'Share / save')!.onPress!();
    expect(share).toHaveBeenCalledWith({ message: JSON.stringify({ hello: 'world' }, null, 2) });
  });

  it('shows a toast when the export fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockGetPersonalData.mockRejectedValue(new Error('offline'));
    await renderSettings();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Export my data' }));
    });
    expect(await screen.findByText('Could not load your data. Please try again.')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
  });

  it('confirms before signing out and only then signs out', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderSettings();
    fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    expect(alert).toHaveBeenCalledWith('Sign out', 'Are you sure you want to sign out?', expect.any(Array));
    expect(mockLogout).not.toHaveBeenCalled();
    await act(async () => {
      await alert.mock.calls[0]![2]!.find((b) => b.style === 'destructive')!.onPress!();
    });
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it('opens the delete-account dialog', async () => {
    await renderSettings();
    expect(screen.queryByText('delete-modal-open')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(screen.getByText('delete-modal-open')).toBeTruthy();
  });
});

describe('Settings in Dutch', () => {
  it('uses the Dutch labels', async () => {
    setLocaleForTests('nl');
    await renderSettings();
    expect(await screen.findByRole('switch', { name: 'Verberg mij voor nieuwe mensen' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Pushmeldingen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Uitloggen' })).toBeTruthy();
  });
});
