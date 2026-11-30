import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockSetGranted = jest.fn();
const mockConsent = jest.fn();
const mockLogout = jest.fn();
const mockUser = jest.fn();
const mockRequestDeletion = jest.fn();
const mockReportUser = jest.fn();
const mockSocialAvailable = jest.fn();

jest.mock('../../hooks/useAnalyticsConsent', () => ({ useAnalyticsConsent: () => mockConsent() }));
jest.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser(), logout: mockLogout }),
}));
jest.mock('../../hooks/useSocialAvailability', () => ({
  useSocialAvailability: () => ({ any: mockSocialAvailable() }),
}));
jest.mock('../../api/gdpr', () => ({
  gdprApi: { requestDeletion: (...a: unknown[]) => mockRequestDeletion(...a) },
}));
jest.mock('../../api/safety', () => ({
  ...jest.requireActual('../../api/safety'),
  safetyApi: { reportUser: (...a: unknown[]) => mockReportUser(...a) },
}));
jest.mock('../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../SocialAuthButtons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text } = require('react-native');
  return {
    SocialAuthButtons: ({ onCredential }: { onCredential: (c: unknown) => void }) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="mock-confirm-google"
        onPress={() => onCredential({ provider: 'google', idToken: 'tok', nonce: 'n1' })}
      >
        <Text>confirm</Text>
      </Pressable>
    ),
  };
});

import { AnalyticsConsentPrompt } from '../AnalyticsConsentPrompt';
import { DeleteAccountModal } from '../DeleteAccountModal';
import { ReportModal } from '../ReportModal';
import { ThemeContext } from '../../design/ThemeContext';
import { createTheme } from '../../design';
import { setLocaleForTests } from '../../i18n';

jest.setTimeout(20000);

const withTheme = (scheme: 'light' | 'dark', node: React.ReactElement) => (
  <ThemeContext.Provider value={createTheme(scheme, false)}>{node}</ThemeContext.Provider>
);

beforeEach(() => {
  setLocaleForTests('en');
  jest.clearAllMocks();
  mockConsent.mockReturnValue({ available: true, loaded: true, answered: false, saving: false, setGranted: mockSetGranted });
  mockUser.mockReturnValue({ id: 'u1', hasPassword: true });
  mockSocialAvailable.mockReturnValue(true);
  mockSetGranted.mockResolvedValue(true);
  mockLogout.mockResolvedValue(undefined);
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => {
  setLocaleForTests(null);
  jest.restoreAllMocks();
});

describe('AnalyticsConsentPrompt', () => {
  it.each(['light', 'dark'] as const)('asks neutrally in the %s theme and stores "Allow"', async (scheme) => {
    render(withTheme(scheme, <AnalyticsConsentPrompt />));
    expect(screen.getByText('Help improve BeSync?')).toBeTruthy();
    expect(screen.getByText('Anonymous usage stats. Off by default.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Allow anonymous usage stats'));
    });
    expect(mockSetGranted).toHaveBeenCalledWith(true);
  });

  it('stores "No thanks" as a decline', async () => {
    render(<AnalyticsConsentPrompt />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('No thanks'));
    });
    expect(mockSetGranted).toHaveBeenCalledWith(false);
  });

  it('is silent once answered, and reads Dutch in NL', () => {
    mockConsent.mockReturnValue({ available: true, loaded: true, answered: true, saving: false, setGranted: mockSetGranted });
    const { unmount } = render(<AnalyticsConsentPrompt />);
    expect(screen.queryByText('Help improve BeSync?')).toBeNull();
    unmount();
    mockConsent.mockReturnValue({ available: true, loaded: true, answered: false, saving: false, setGranted: mockSetGranted });
    setLocaleForTests('nl');
    render(<AnalyticsConsentPrompt />);
    expect(screen.getByText('Help je mee BeSync te verbeteren?')).toBeTruthy();
    expect(screen.getByLabelText('Nee, bedankt')).toBeTruthy();
  });
});

describe('DeleteAccountModal', () => {
  const open = (scheme: 'light' | 'dark' = 'light') =>
    render(withTheme(scheme, <DeleteAccountModal visible onClose={jest.fn()} />));

  it.each(['light', 'dark'] as const)('renders the password form in the %s theme', (scheme) => {
    open(scheme);
    expect(screen.getByText('Delete Account')).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.getByLabelText('Type DELETE to confirm')).toBeTruthy();
  });

  it('keeps Delete disabled until DELETE and a password are entered, then sends the password', async () => {
    mockRequestDeletion.mockResolvedValue({ message: 'Deactivated.', completionDate: '2030-01-15T00:00:00.000Z' });
    const onClose = jest.fn();
    render(<DeleteAccountModal visible onClose={onClose} />);
    expect(screen.getByLabelText('Delete').props.accessibilityState.disabled).toBe(true);
    fireEvent.changeText(screen.getByLabelText('Password'), 'hunter2');
    fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'delete');
    expect(screen.getByLabelText('Delete').props.accessibilityState.disabled).toBe(true);
    fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    expect(screen.getByLabelText('Delete').props.accessibilityState.disabled).toBe(false);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Delete'));
    });
    expect(mockRequestDeletion).toHaveBeenCalledWith({ password: 'hunter2' });
    expect(onClose).toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith('Account deactivated', expect.stringContaining('Deactivated.'));
    expect((Alert.alert as jest.Mock).mock.calls[0][1]).toContain('permanently deleted on or after');
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it('shows the server error and does not log out', async () => {
    mockRequestDeletion.mockRejectedValue({ response: { status: 401, data: { message: 'Wrong password.' } } });
    render(<DeleteAccountModal visible onClose={jest.fn()} />);
    fireEvent.changeText(screen.getByLabelText('Password'), 'nope');
    fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Delete'));
    });
    expect(Alert.alert).toHaveBeenCalledWith('Could not delete your account', 'Wrong password.');
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('confirms a social-only account with the provider credential', async () => {
    mockUser.mockReturnValue({ id: 'u1', hasPassword: false });
    mockRequestDeletion.mockResolvedValue({ message: 'Done.', completionDate: 'not a date' });
    render(<DeleteAccountModal visible onClose={jest.fn()} />);
    expect(screen.queryByLabelText('Password')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByLabelText('mock-confirm-google'));
    });
    expect(mockRequestDeletion).toHaveBeenCalledWith({ socialProvider: 'google', idToken: 'tok', nonce: 'n1' });
    expect(Alert.alert).toHaveBeenCalledWith('Account deactivated', 'Done.');
  });

  it('reads Dutch in NL', () => {
    setLocaleForTests('nl');
    open();
    expect(screen.getByText('Account verwijderen')).toBeTruthy();
    expect(screen.getByLabelText('Wachtwoord')).toBeTruthy();
    expect(screen.getByLabelText('Typ DELETE om te bevestigen')).toBeTruthy();
  });
});

describe('ReportModal', () => {
  const props = { visible: true, onClose: jest.fn(), onReported: jest.fn(), targetUserId: 'u9' };

  it.each(['light', 'dark'] as const)('renders every reason in the %s theme', (scheme) => {
    render(withTheme(scheme, <ReportModal {...props} targetUserName="Sam" />));
    expect(screen.getByText('Report User')).toBeTruthy();
    expect(screen.getByText('Why are you reporting Sam? They will also be blocked.')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(7);
  });

  it('says a report from a chat also ends the chat', () => {
    render(withTheme('light', <ReportModal {...props} targetUserName="Sam" conversationId="c1" />));
    expect(
      screen.getByText('Why are you reporting Sam? They will also be blocked, and this chat will end.'),
    ).toBeTruthy();
  });

  it('asks for a reason before submitting', () => {
    render(<ReportModal {...props} />);
    fireEvent.press(screen.getByLabelText('Submit Report'));
    expect(Alert.alert).toHaveBeenCalledWith('Select a reason', 'Please select why you are reporting this user.');
    expect(mockReportUser).not.toHaveBeenCalled();
  });

  it('submits the reason, trimmed description and conversation id', async () => {
    mockReportUser.mockResolvedValue({});
    const onReported = jest.fn();
    render(<ReportModal {...props} onReported={onReported} targetUserName="Sam" conversationId="c1" />);
    fireEvent.press(screen.getByLabelText('Harassment'));
    expect(screen.getByLabelText('Harassment').props.accessibilityState.checked).toBe(true);
    fireEvent.changeText(screen.getByLabelText('Additional details'), '  rude  ');
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Submit Report'));
    });
    expect(mockReportUser).toHaveBeenCalledWith({
      reportedUserId: 'u9',
      reason: 'HARASSMENT',
      description: 'rude',
      conversationId: 'c1',
    });
    expect(Alert.alert).toHaveBeenCalledWith(
      'Report Submitted',
      'Thank you for keeping BeSync safe. Sam has been blocked and this chat has ended.',
    );
    expect(onReported).toHaveBeenCalledTimes(1);
  });

  it('sends no description when empty and shows the fallback on failure', async () => {
    mockReportUser.mockRejectedValue(new Error('boom'));
    render(<ReportModal {...props} />);
    fireEvent.press(screen.getByLabelText('Spam'));
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Submit Report'));
    });
    expect(mockReportUser).toHaveBeenCalledWith(expect.objectContaining({ reason: 'SPAM', description: undefined }));
    expect(Alert.alert).toHaveBeenCalledWith('Could not submit report', expect.any(String));
    expect(props.onReported).not.toHaveBeenCalled();
  });

  const layoutHeader = (headerWidth: number, cancelWidth: number) =>
    act(() => {
      fireEvent(screen.getByTestId('report-header'), 'layout', {
        nativeEvent: { layout: { width: headerWidth, height: 60, x: 0, y: 0 } },
      });
      fireEvent(screen.getByTestId('report-cancel-slot'), 'layout', {
        nativeEvent: { layout: { width: cancelWidth, height: 44, x: 0, y: 0 } },
      });
    });
  const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

  it('one row on a 375pt phone: equal slots, title flex 1 with at least 120pt, capped header text', () => {
    setLocaleForTests('nl');
    render(<ReportModal {...props} />);
    layoutHeader(375, 80); // row = 375 - 2 * 16 = 343
    const title = screen.getByTestId('report-title');
    expect(title.props.numberOfLines).toBe(2);
    expect(title.props.maxFontSizeMultiplier).toBe(1.5);
    expect(flat('report-title')).toMatchObject({ flex: 1, textAlign: 'center' });
    expect(flat('report-title').position).toBeUndefined();
    expect(flat('report-header').flexDirection).toBe('row');
    expect(flat('report-spacer-slot')).toMatchObject({ width: 80 });
    const cancel = screen.getByLabelText('Annuleer');
    expect(StyleSheet.flatten(cancel.props.style)).toMatchObject({ minHeight: 44, minWidth: 44 });
  });

  it('keeps one row until the title would drop under 120pt (boundary of the real layout logic)', () => {
    setLocaleForTests('nl');
    render(<ReportModal {...props} />);
    // row = header - 32 (space.md each side); title = row - 2 * cancel slot (80) = header - 192.
    layoutHeader(312, 80); // title exactly 120pt
    expect(flat('report-header').flexDirection).toBe('row');
    expect(screen.getByTestId('report-spacer-slot')).toBeTruthy();
    layoutHeader(311, 80); // 119pt
    expect(flat('report-header').flexDirection).toBe('column');
    expect(screen.queryByTestId('report-spacer-slot')).toBeNull();
  });

  it('stacks Cancel above a full-width title when a wide Cancel would leave the title under 120pt', () => {
    setLocaleForTests('nl');
    render(<ReportModal {...props} />);
    layoutHeader(320, 150); // row = 288, 288 - 300 < 120
    expect(flat('report-header')).toMatchObject({ flexDirection: 'column', alignItems: 'stretch' });
    expect(screen.queryByTestId('report-spacer-slot')).toBeNull();
    expect(flat('report-title').flex).toBeUndefined();
    expect(flat('report-title')).toMatchObject({ textAlign: 'center' });
    expect(screen.getByTestId('report-title').props.numberOfLines).toBe(2);
    expect(flat('report-cancel-slot')).toMatchObject({ alignSelf: 'flex-start', minHeight: 44 });
  });

  it('reads Dutch in NL, with the default user name translated', () => {
    setLocaleForTests('nl');
    render(<ReportModal {...props} />);
    expect(screen.getByText('Gebruiker melden')).toBeTruthy();
    expect(screen.getByText('Waarom meld je deze persoon? Deze persoon wordt ook geblokkeerd.')).toBeTruthy();
    expect(screen.getByLabelText('Nepprofiel')).toBeTruthy();
  });
});
