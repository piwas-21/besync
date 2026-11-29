import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockSendOtp = jest.fn();
const mockVerifyOtp = jest.fn();

jest.mock('../../../api/verification', () => ({
  verificationApi: {
    sendOtp: (...a: unknown[]) => mockSendOtp(...a),
    verifyOtp: (...a: unknown[]) => mockVerifyOtp(...a),
  },
}));

import { PhoneVerification } from '../PhoneVerification';
import { ThemeContext } from '../../../design/ThemeContext';
import { createTheme } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

jest.setTimeout(20000);

const onSubmitted = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
});
afterEach(() => {
  setLocaleForTests(null);
  jest.useRealTimers();
});

const sendTo = async (phone: string) => {
  fireEvent.changeText(screen.getByLabelText('Phone number'), phone);
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
  });
};

describe('PhoneVerification', () => {
  it('rejects a number that is not in international format without calling the API', async () => {
    render(<PhoneVerification onSubmitted={onSubmitted} />);
    await sendTo('0612345678');
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Use international format, e.g. +31612345678')).toBeTruthy();
    expect(mockSendOtp).not.toHaveBeenCalled();
  });

  it('sends the trimmed number with the chosen channel and moves on to the code step', async () => {
    mockSendOtp.mockResolvedValue({ id: 'v1' });
    render(<PhoneVerification onSubmitted={onSubmitted} />);
    fireEvent.press(screen.getByRole('radio', { name: 'WhatsApp' }));
    await sendTo(' +31612345678 ');
    await waitFor(() => expect(mockSendOtp).toHaveBeenCalledWith('+31612345678', 'whatsapp'));
    expect(await screen.findByLabelText('Verification code')).toBeTruthy();
    expect(screen.getByText('Resend code in 30s')).toBeTruthy();
  });

  it('shows the server message when sending fails, else the fallback', async () => {
    mockSendOtp.mockRejectedValueOnce({ response: { data: { message: ['Too many tries', 'Wait a bit'] } } });
    render(<PhoneVerification onSubmitted={onSubmitted} />);
    await sendTo('+31612345678');
    expect(await screen.findByText('Too many tries\nWait a bit')).toBeTruthy();

    mockSendOtp.mockRejectedValueOnce(new Error('network'));
    fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('Could not send the code. Please try again.')).toBeTruthy();
  });

  it('verifies the code with the verification id and calls onSubmitted on success', async () => {
    mockSendOtp.mockResolvedValue({ id: 'v1' });
    mockVerifyOtp.mockResolvedValue({ success: true });
    render(<PhoneVerification onSubmitted={onSubmitted} />);
    await sendTo('+31612345678');
    const input = await screen.findByLabelText('Verification code');

    fireEvent.press(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('Enter the 6-digit code.')).toBeTruthy();
    expect(mockVerifyOtp).not.toHaveBeenCalled();

    fireEvent.changeText(input, '12a34b56');
    expect(input.props.value).toBe('123456');
    fireEvent.press(screen.getByRole('button', { name: 'Verify' }));
    await waitFor(() => expect(mockVerifyOtp).toHaveBeenCalledWith('v1', '123456'));
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1));
  });

  it('shows the rejection text, and the fallback when the server gives none', async () => {
    mockSendOtp.mockResolvedValue({ id: 'v1' });
    mockVerifyOtp.mockResolvedValueOnce({ success: false, error: 'Code expired' });
    render(<PhoneVerification onSubmitted={onSubmitted} />);
    await sendTo('+31612345678');
    fireEvent.changeText(await screen.findByLabelText('Verification code'), '123456');
    fireEvent.press(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('Code expired')).toBeTruthy();

    mockVerifyOtp.mockResolvedValueOnce({ success: false });
    fireEvent.press(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('That code is not correct.')).toBeTruthy();
    expect(onSubmitted).not.toHaveBeenCalled();
  });

  it('keeps resend disabled during the 30 s cooldown and enables it afterwards', async () => {
    jest.useFakeTimers();
    mockSendOtp.mockResolvedValue({ id: 'v1' });
    render(<PhoneVerification onSubmitted={onSubmitted} />);
    await sendTo('+31612345678');
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole('button', { name: 'Resend code in 30s' }).props.accessibilityState.disabled).toBe(true);
    for (let i = 0; i < 30; i += 1) {
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    }
    expect(screen.getByRole('button', { name: 'Resend code' }).props.accessibilityState.disabled).toBe(false);
  });

  it('goes back to the number step with "Use a different number"', async () => {
    mockSendOtp.mockResolvedValue({ id: 'v1' });
    render(<PhoneVerification onSubmitted={onSubmitted} />);
    await sendTo('+31612345678');
    await screen.findByLabelText('Verification code');
    fireEvent.press(screen.getByRole('button', { name: 'Use a different number' }));
    expect(screen.getByLabelText('Phone number')).toBeTruthy();
    expect(screen.queryByLabelText('Verification code')).toBeNull();
  });

  it('renders in Dutch', async () => {
    setLocaleForTests('nl');
    render(<PhoneVerification onSubmitted={onSubmitted} />);
    expect(screen.getByLabelText('Telefoonnummer')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Code versturen' })).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Telefoonnummer'), '0612');
    fireEvent.press(screen.getByRole('button', { name: 'Code versturen' }));
    expect(await screen.findByText('Gebruik het internationale formaat, bijv. +31612345678')).toBeTruthy();
  });

  it.each(['light', 'dark'] as const)('renders in the %s theme with its error colour', async (scheme) => {
    const theme = createTheme(scheme, false);
    render(
      <ThemeContext.Provider value={theme}>
        <PhoneVerification onSubmitted={onSubmitted} />
      </ThemeContext.Provider>,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
    const message = await screen.findByText('Use international format, e.g. +31612345678');
    const flat = Object.assign({}, ...[message.props.style].flat(2).filter(Boolean));
    expect(flat.color).toBe(theme.colors.danger);
  });
});
