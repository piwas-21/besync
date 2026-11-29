import React from 'react';
import { Alert, Linking } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

let mockUser: Record<string, boolean> | null = {};
const mockRefreshUser = jest.fn().mockResolvedValue(undefined);
const mockTrack = jest.fn();
const mockRequestPermission = jest.fn();
const mockLaunchCamera = jest.fn();
const mockInitiate = jest.fn();
const mockUpload = jest.fn();

jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, refreshUser: mockRefreshUser }),
}));
jest.mock('../../../services/analytics', () => ({ track: (...a: unknown[]) => mockTrack(...a) }));
jest.mock('../../../api/verification', () => ({
  verificationApi: {
    sendOtp: jest.fn(),
    verifyOtp: jest.fn(),
    initiateSelfie: (...a: unknown[]) => mockInitiate(...a),
    uploadSelfie: (...a: unknown[]) => mockUpload(...a),
  },
}));
jest.mock('../../../utils/imageUpload', () => ({ prepareImageForUpload: jest.fn().mockResolvedValue('file://prepared.jpg') }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: (...a: unknown[]) => mockRequestPermission(...a),
  launchCameraAsync: (...a: unknown[]) => mockLaunchCamera(...a),
  CameraType: { front: 'front' },
}));

import { VerificationScreen } from '../VerificationScreen';
import { ThemeContext } from '../../../design/ThemeContext';
import { createTheme } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

jest.setTimeout(20000);

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = {};
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

describe('VerificationScreen', () => {
  it('lists both checks as to do, and opens the phone step and back', () => {
    render(<VerificationScreen />);
    expect(screen.getByText('Verified profiles build trust. Complete both checks to show your badges.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Selfie verification, Verify' }).props.accessibilityState.disabled).toBe(false);
    fireEvent.press(screen.getByRole('button', { name: 'Phone verification, Verify' }));
    expect(screen.getByRole('header', { name: 'Verify your phone' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Confirm your number with a one-time code')).toBeTruthy();
  });

  it('shows verified checks as done: status in the label, no button role, no hint', () => {
    mockUser = { phoneVerified: true, soulIdVerified: true };
    render(<VerificationScreen />);
    expect(screen.getAllByText('Verified')).toHaveLength(2);
    for (const name of ['Phone verification, Verified', 'Selfie verification, Verified']) {
      const row = screen.getByLabelText(name);
      expect(row.props.accessibilityRole).not.toBe('button');
      expect(row.props.accessibilityHint).toBeUndefined();
    }
    expect(screen.queryByRole('button', { name: /verification/ })).toBeNull();
  });

  it('keeps the hint and button role on a row that still needs action, and reads the status in NL', () => {
    setLocaleForTests('nl');
    render(<VerificationScreen />);
    const row = screen.getByRole('button', { name: 'Telefoonverificatie, Verifiëren' });
    expect(row.props.accessibilityHint).toBe('Bevestig je nummer met een eenmalige code');
  });

  it('marks the selfie as submitted after a good upload, tracks it and refreshes the user', async () => {
    mockRequestPermission.mockResolvedValue({ granted: true });
    mockLaunchCamera.mockResolvedValue({ canceled: false, assets: [{ uri: 'file://shot.jpg' }] });
    mockInitiate.mockResolvedValue({ id: 'req1' });
    mockUpload.mockResolvedValue({ verified: true });
    render(<VerificationScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Selfie verification, Verify' }));
    fireEvent.press(screen.getByRole('button', { name: 'Take selfie' }));
    await waitFor(() => expect(mockUpload).toHaveBeenCalledWith('req1', 'file://prepared.jpg'));
    expect(await screen.findByText('Submitted, pending confirmation')).toBeTruthy();
    expect(mockTrack).toHaveBeenCalledWith('verification_submitted', { method: 'selfie' });
    expect(mockRefreshUser).toHaveBeenCalledTimes(1);
  });

  it('shows the reason when the selfie does not match, else the fallback', async () => {
    mockRequestPermission.mockResolvedValue({ granted: true });
    mockLaunchCamera.mockResolvedValue({ canceled: false, assets: [{ uri: 'file://shot.jpg' }] });
    mockInitiate.mockResolvedValue({ id: 'req1' });
    mockUpload.mockResolvedValueOnce({ verified: false, reason: 'Face not visible' });
    render(<VerificationScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Selfie verification, Verify' }));
    fireEvent.press(screen.getByRole('button', { name: 'Take selfie' }));
    expect(await screen.findByText('Face not visible')).toBeTruthy();

    mockUpload.mockResolvedValueOnce({ verified: false });
    fireEvent.press(screen.getByRole('button', { name: 'Take selfie' }));
    expect(await screen.findByText('We could not match your selfie. Please try again.')).toBeTruthy();
  });

  it('asks for camera access with a Settings shortcut when permission is denied', async () => {
    mockRequestPermission.mockResolvedValue({ granted: false });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    render(<VerificationScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Selfie verification, Verify' }));
    fireEvent.press(screen.getByRole('button', { name: 'Take selfie' }));
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    const [title, body, buttons] = alert.mock.calls[0];
    expect(title).toBe('Camera permission needed');
    expect(body).toContain('camera access');
    expect(buttons?.map((b) => b.text)).toEqual(['Cancel', 'Open Settings']);
    buttons?.[1].onPress?.();
    expect(openSettings).toHaveBeenCalled();
    expect(mockLaunchCamera).not.toHaveBeenCalled();
    alert.mockRestore();
    openSettings.mockRestore();
  });

  it('renders in Dutch', () => {
    setLocaleForTests('nl');
    render(<VerificationScreen />);
    expect(screen.getByText('Bevestig je nummer met een eenmalige code')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Selfieverificatie, Verifiëren' }));
    expect(screen.getByRole('header', { name: 'Verifieer je selfie' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Selfie maken' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Terug' })).toBeTruthy();
  });

  it.each(['light', 'dark'] as const)('paints the %s theme background', (scheme) => {
    const theme = createTheme(scheme, false);
    const { toJSON } = render(
      <ThemeContext.Provider value={theme}>
        <VerificationScreen />
      </ThemeContext.Provider>,
    );
    const root = toJSON() as unknown as { props: { style: { backgroundColor?: string } } };
    expect(root.props.style).toMatchObject({ backgroundColor: theme.colors.bg });
  });
});
