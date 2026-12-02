import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockBlockUser = jest.fn();
const mockReportUser = jest.fn();
jest.mock('../../../api/safety', () => ({
  ...jest.requireActual('../../../api/safety'),
  safetyApi: {
    blockUser: (...a: unknown[]) => mockBlockUser(...a),
    reportUser: (...a: unknown[]) => mockReportUser(...a),
  },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));

import { ThemeProvider, ToastProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import { track } from '../../../services/analytics';
import { resetSafetyEvents, subscribeUserBlocked } from '../../../services/safetyEvents';
import { SafetySheet, type SafetySheetProps } from '../SafetySheet';

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const baseProps = (over: Partial<SafetySheetProps> = {}): SafetySheetProps => ({
  visible: true,
  onClose: jest.fn(),
  userId: 'u9',
  userName: 'Sam',
  ...over,
});

const tree = (props: SafetySheetProps) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <ThemeProvider scheme="light">
      <ToastProvider>
        <SafetySheet {...props} />
      </ToastProvider>
    </ThemeProvider>
  </SafeAreaProvider>
);

const renderSheet = (over: Partial<SafetySheetProps> = {}) => {
  const props = baseProps(over);
  const utils = render(tree(props));
  return { props, ...utils, update: (next: Partial<SafetySheetProps>) => utils.rerender(tree({ ...props, ...next })) };
};

const press = (name: string, role: 'button' | 'radio' = 'button') =>
  fireEvent.press(screen.getByRole(role, { name }));
const pressAsync = async (name: string) => {
  await act(async () => {
    press(name);
  });
};

const toReportDetails = (reason = 'Harassment') => {
  press('Report Sam');
  press(reason, 'radio');
};

beforeEach(() => {
  jest.clearAllMocks();
  resetSafetyEvents();
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

describe('SafetySheet menu', () => {
  it('shows the name, that they will not be told, and a Report and a Block row', () => {
    renderSheet();
    expect(screen.getByText('Sam')).toBeTruthy();
    expect(screen.getByText("Sam won't be told.")).toBeTruthy();
    expect(screen.getByText("Our team reviews every report. They're blocked and hidden from you right away.")).toBeTruthy();
    expect(screen.getByText("You won't see each other again.")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Report Sam' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Block Sam' })).toBeTruthy();
  });

  it('has a Hide row only when onHide is given, and Hide hides, closes and asks nothing', () => {
    const first = renderSheet();
    expect(screen.queryByRole('button', { name: 'Hide Sam' })).toBeNull();
    first.unmount();

    const onHide = jest.fn();
    const { props } = renderSheet({ onHide });
    press('Hide Sam');
    expect(onHide).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(mockReportUser).not.toHaveBeenCalled();
    expect(mockBlockUser).not.toHaveBeenCalled();
  });

  it('opens Safety tips, closing the sheet first, only when a handler is given', () => {
    const first = renderSheet();
    expect(screen.queryByRole('button', { name: 'Safety tips' })).toBeNull();
    first.unmount();

    const onOpenSafetyTips = jest.fn();
    const { props } = renderSheet({ onOpenSafetyTips });
    press('Safety tips');
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(onOpenSafetyTips).toHaveBeenCalledTimes(1);
  });

  it('uses a generic name when none is known', () => {
    renderSheet({ userName: '' });
    expect(screen.getByRole('button', { name: 'Report this user' })).toBeTruthy();
  });
});

describe('SafetySheet report', () => {
  it('goes menu, reason, details, done; sends the reason and the trimmed note; not conversationId outside a chat', async () => {
    mockReportUser.mockResolvedValue({});
    const onDone = jest.fn();
    const { props } = renderSheet({ onDone });
    press('Report Sam');

    expect(screen.getByText('Report Sam')).toBeTruthy();
    expect(screen.getByText("Sam won't be told. They're blocked and hidden from you right away.")).toBeTruthy();
    expect(screen.getByText('In danger right now? Call 112.')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(7);
    expect(mockReportUser).not.toHaveBeenCalled();

    press('Harassment', 'radio');
    expect(screen.getByRole('button', { name: 'Reason: Harassment' })).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Additional details'), '  rude  ');
    await pressAsync('Send report');

    expect(mockReportUser).toHaveBeenCalledTimes(1);
    const payload = mockReportUser.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toEqual({ reportedUserId: 'u9', reason: 'HARASSMENT', description: 'rude' });
    expect(payload.conversationId).toBeUndefined();
    expect(track).toHaveBeenCalledWith('report_submitted');

    expect(screen.getByText('Thanks for telling us')).toBeTruthy();
    expect(screen.getByText("Our team will review it. Sam is blocked, so you won't see them again.")).toBeTruthy();
    expect(screen.getByText('You can follow it in Help, under Support updates.')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('sends no description for an empty note and lets the person change the reason', async () => {
    mockReportUser.mockResolvedValue({});
    renderSheet();
    toReportDetails('Spam');
    press('Reason: Spam');
    expect(screen.getAllByRole('radio')).toHaveLength(7);
    press('Scam / catfish', 'radio');
    await pressAsync('Send report');
    expect(mockReportUser).toHaveBeenCalledWith(expect.objectContaining({ reason: 'SCAM', description: undefined }));
  });

  it('sends the conversation id from a chat, and the copy says the chat ends', async () => {
    mockReportUser.mockResolvedValue({});
    renderSheet({ initialStep: 'reason', conversationId: 'c1' });
    expect(screen.getByText("Sam won't be told. They're blocked and hidden from you right away, and this chat ends.")).toBeTruthy();
    press('Fake profile', 'radio');
    await pressAsync('Send report');
    expect(mockReportUser).toHaveBeenCalledWith({
      reportedUserId: 'u9',
      reason: 'FAKE_PROFILE',
      description: undefined,
      conversationId: 'c1',
    });
    expect(screen.getByText("Our team will review it. Sam is blocked, so you won't see them again, and this chat has ended.")).toBeTruthy();
  });

  it('sends once on a double tap', async () => {
    let release: () => void = () => undefined;
    mockReportUser.mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
    renderSheet();
    toReportDetails();
    await act(async () => {
      press('Send report');
      press('Send report');
    });
    expect(mockReportUser).toHaveBeenCalledTimes(1);
    await act(async () => {
      release();
    });
    expect(screen.getByText('Thanks for telling us')).toBeTruthy();
  });

  it('changing the reason while a report is sending never sends a second one in the same opening', async () => {
    let release: () => void = () => undefined;
    mockReportUser.mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
    renderSheet();
    toReportDetails('Spam');
    await pressAsync('Send report');
    press('Reason: Spam');
    press('Scam / catfish', 'radio');
    // Still the same opening: the button keeps showing the running send, and pressing it sends nothing.
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /^(Send report|Sending\.\.\.)$/ }));
    });
    expect(mockReportUser).toHaveBeenCalledTimes(1);
    await act(async () => {
      release();
    });
    expect(screen.getByText('Thanks for telling us')).toBeTruthy();
    expect(mockReportUser).toHaveBeenCalledTimes(1);
  });

  it('stays on the details step with the message when sending fails, and the limit text for a 429', async () => {
    mockReportUser.mockRejectedValueOnce(new Error('offline'));
    const onDone = jest.fn();
    renderSheet({ onDone });
    toReportDetails();
    fireEvent.changeText(screen.getByLabelText('Additional details'), 'keep me');
    await pressAsync('Send report');
    expect(screen.getByText('Failed to send the report. Please try again.')).toBeTruthy();
    expect(screen.getByLabelText('Additional details').props.value).toBe('keep me');

    mockReportUser.mockRejectedValueOnce({ response: { status: 429 } });
    await pressAsync('Send report');
    expect(screen.getByText("You've sent a lot of reports recently. Please try again later.")).toBeTruthy();
    expect(screen.queryByText('Thanks for telling us')).toBeNull();
    expect(onDone).not.toHaveBeenCalled();

    mockReportUser.mockResolvedValueOnce({});
    await pressAsync('Send report');
    expect(screen.getByText('Thanks for telling us')).toBeTruthy();
  });

  it('Done closes, emits the safety event and runs onDone exactly once', async () => {
    mockReportUser.mockResolvedValue({});
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    const onDone = jest.fn();
    const { props } = renderSheet({ onDone });
    toReportDetails();
    await pressAsync('Send report');
    expect(seen).not.toHaveBeenCalled();

    press('Done');
    press('Done');
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith('u9');
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('dismissing the done step with Close counts as done, once', async () => {
    mockReportUser.mockResolvedValue({});
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    const onDone = jest.fn();
    renderSheet({ onDone });
    toReportDetails();
    await pressAsync('Send report');
    press('Close');
    press('Done');
    expect(seen).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('closing before sending reports nobody and tells nobody', () => {
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    const onDone = jest.fn();
    const { props } = renderSheet({ onDone });
    toReportDetails();
    press('Close');
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(mockReportUser).not.toHaveBeenCalled();
    expect(seen).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('Back goes details, reason, menu, and closes from the first step', () => {
    const { props } = renderSheet({ initialStep: 'reason' });
    press('Fake profile', 'radio');
    press('Back');
    expect(screen.getAllByRole('radio')).toHaveLength(7);
    press('Back');
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});

describe('SafetySheet block', () => {
  it('asks in the sheet, lists the consequences, and sends one request on confirm', async () => {
    mockBlockUser.mockResolvedValue({});
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    const onDone = jest.fn();
    const { props } = renderSheet({ onDone });
    press('Block Sam');

    expect(screen.getByText('Block Sam?')).toBeTruthy();
    expect(screen.getByText("You won't see each other again.")).toBeTruthy();
    expect(screen.getByText('Any chat with them ends.')).toBeTruthy();
    expect(screen.getByText("Sam won't be told.")).toBeTruthy();
    expect(screen.getByText('You can unblock anytime in Settings, under Blocked users.')).toBeTruthy();
    expect(mockBlockUser).not.toHaveBeenCalled();

    await act(async () => {
      press('Block Sam');
      press('Block Sam');
    });
    expect(mockBlockUser).toHaveBeenCalledTimes(1);
    expect(mockBlockUser).toHaveBeenCalledWith('u9');
    expect(track).toHaveBeenCalledWith('block_submitted');
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith('u9');
    expect(screen.getByText('Sam is blocked.')).toBeTruthy();
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('Report instead goes to the reason step without blocking', () => {
    renderSheet();
    press('Block Sam');
    press('Report Sam instead');
    expect(screen.getAllByRole('radio')).toHaveLength(7);
    expect(mockBlockUser).not.toHaveBeenCalled();
    press('Back');
    expect(screen.getByText('Block Sam?')).toBeTruthy();
  });

  it('Cancel returns to the menu with no request', () => {
    const { props } = renderSheet();
    press('Block Sam');
    press('Cancel');
    expect(screen.getByRole('button', { name: 'Report Sam' })).toBeTruthy();
    expect(mockBlockUser).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('opened straight at the confirm (chat), Cancel closes the sheet with no request', () => {
    const { props } = renderSheet({ initialStep: 'blockConfirm', conversationId: 'c1' });
    expect(screen.getByText('Block Sam?')).toBeTruthy();
    press('Cancel');
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(mockBlockUser).not.toHaveBeenCalled();
  });

  it('keeps the confirm step and shows an error toast when blocking fails', async () => {
    mockBlockUser.mockRejectedValueOnce(new Error('offline'));
    const onDone = jest.fn();
    const { props } = renderSheet({ onDone });
    press('Block Sam');
    await pressAsync('Block Sam');
    expect(screen.getByText('Failed to block user. Please try again.')).toBeTruthy();
    expect(screen.getByText('Block Sam?')).toBeTruthy();
    expect(props.onClose).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalledWith('block_submitted');
  });
});

describe('SafetySheet opening and language', () => {
  it('starts again at its first step every time it opens', () => {
    const { update } = renderSheet();
    press('Report Sam');
    expect(screen.getAllByRole('radio')).toHaveLength(7);
    update({ visible: false });
    update({ visible: true });
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Block Sam' })).toBeTruthy();
  });

  it('opens at the reason step when asked to', () => {
    renderSheet({ initialStep: 'reason' });
    expect(screen.getAllByRole('radio')).toHaveLength(7);
  });

  it('reads Dutch', async () => {
    setLocaleForTests('nl');
    mockReportUser.mockResolvedValue({});
    renderSheet({ onHide: jest.fn() });
    expect(screen.getByText('Sam krijgt hier niets van te horen.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sam verbergen' })).toBeTruthy();
    press('Sam melden');
    expect(screen.getByText('Direct in gevaar? Bel 112.')).toBeTruthy();
    press('Nepprofiel', 'radio');
    await pressAsync('Melding versturen');
    expect(screen.getByText('Bedankt dat je het ons vertelt')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Klaar' })).toBeTruthy();
  });
});

describe('SafetySheet target stays fixed (review T-227)', () => {
  it('reports and hides the person the sheet opened for, even when userId changes behind it', async () => {
    mockReportUser.mockResolvedValue({});
    const seen: string[] = [];
    subscribeUserBlocked((id) => seen.push(id));
    const { update } = renderSheet();
    toReportDetails();
    update({ userId: 'other', userName: 'Kim' });
    expect(screen.getByText('Report Sam')).toBeTruthy();
    expect(screen.queryByText(/Kim/)).toBeNull();
    await pressAsync('Send report');
    expect(mockReportUser).toHaveBeenCalledWith(expect.objectContaining({ reportedUserId: 'u9' }));
    await pressAsync('Done');
    expect(seen).toEqual(['u9']);
  });

  it('still hides the reported person once when unmounted on the done step', async () => {
    mockReportUser.mockResolvedValue({});
    const seen: string[] = [];
    subscribeUserBlocked((id) => seen.push(id));
    const { unmount } = renderSheet();
    toReportDetails();
    await pressAsync('Send report');
    expect(seen).toEqual([]);
    unmount();
    expect(seen).toEqual(['u9']);
  });

  it('still hides the reported person when closed from outside on the done step', async () => {
    mockReportUser.mockResolvedValue({});
    const seen: string[] = [];
    subscribeUserBlocked((id) => seen.push(id));
    const { update } = renderSheet();
    toReportDetails();
    await pressAsync('Send report');
    update({ visible: false });
    expect(seen).toEqual(['u9']);
  });

  it('emits one event for the original target when unmounted while the report is pending', async () => {
    let release: (value: unknown) => void = () => undefined;
    mockReportUser.mockReturnValue(new Promise((resolve) => (release = resolve)));
    const seen: string[] = [];
    subscribeUserBlocked((id) => seen.push(id));
    const { unmount, update } = renderSheet();
    toReportDetails();
    await act(async () => {
      press('Send report');
    });
    // The person behind the sheet changes, then the sheet goes away before the server answers.
    update({ userId: 'u10', userName: 'Kim' });
    unmount();
    expect(seen).toEqual([]);
    await act(async () => {
      release({});
    });
    expect(seen).toEqual(['u9']);
  });

  it('a report from an earlier opening emits for its own target and never advances the reopened sheet', async () => {
    let release: (value: unknown) => void = () => undefined;
    mockReportUser.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    const seen: string[] = [];
    subscribeUserBlocked((id) => seen.push(id));
    const { update } = renderSheet();
    toReportDetails();
    await act(async () => {
      press('Send report');
    });
    // Closed from outside while Sam's report is in flight, then reopened for Kim.
    update({ visible: false });
    update({ visible: true, userId: 'u10', userName: 'Kim' });
    await act(async () => {
      release({});
    });
    expect(mockReportUser).toHaveBeenCalledWith(expect.objectContaining({ reportedUserId: 'u9' }));
    expect(seen).toEqual(['u9']);
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Report Kim' })).toBeTruthy();
    update({ visible: false });
    expect(seen).toEqual(['u9']);
  });

  it('a late failure from an earlier opening never shows in the reopened form, which still sends', async () => {
    let fail: (error: unknown) => void = () => undefined;
    mockReportUser.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    const seen: string[] = [];
    subscribeUserBlocked((id) => seen.push(id));
    const { update } = renderSheet();
    toReportDetails();
    await act(async () => {
      press('Send report');
    });
    update({ visible: false });
    update({ visible: true, userId: 'u10', userName: 'Kim' });
    press('Report Kim');
    press('Harassment', 'radio');
    await act(async () => fail(new Error('offline')));
    expect(screen.queryByText(/Failed to send the report/)).toBeNull();
    expect(seen).toEqual([]);

    mockReportUser.mockResolvedValueOnce({});
    await pressAsync('Send report');
    expect(mockReportUser).toHaveBeenLastCalledWith(expect.objectContaining({ reportedUserId: 'u10' }));
    await pressAsync('Done');
    expect(seen).toEqual(['u10']);
  });

  it('the reopened form sends its own report while the earlier one is still running', async () => {
    let finish: (value: unknown) => void = () => undefined;
    mockReportUser.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const seen: string[] = [];
    subscribeUserBlocked((id) => seen.push(id));
    const { update } = renderSheet();
    toReportDetails();
    await act(async () => {
      press('Send report');
    });
    update({ visible: false });
    update({ visible: true, userId: 'u10', userName: 'Kim' });
    press('Report Kim');
    press('Harassment', 'radio');
    mockReportUser.mockResolvedValueOnce({});
    await pressAsync('Send report');
    expect(mockReportUser).toHaveBeenCalledTimes(2);
    expect(mockReportUser).toHaveBeenLastCalledWith(expect.objectContaining({ reportedUserId: 'u10' }));
    await act(async () => finish({}));
    expect(seen).toEqual(['u9']);
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
    await pressAsync('Done');
    expect(seen).toEqual(['u9', 'u10']);
  });

  it('emits once, only when the done step is dismissed, when the sheet stays mounted', async () => {
    let release: (value: unknown) => void = () => undefined;
    mockReportUser.mockReturnValue(new Promise((resolve) => (release = resolve)));
    const seen: string[] = [];
    subscribeUserBlocked((id) => seen.push(id));
    const { unmount } = renderSheet();
    toReportDetails();
    await act(async () => {
      press('Send report');
    });
    await act(async () => {
      release({});
    });
    expect(seen).toEqual([]);
    await pressAsync('Done');
    expect(seen).toEqual(['u9']);
    unmount();
    expect(seen).toEqual(['u9']);
  });

  it('blocks once on a double tap', async () => {
    let release: () => void = () => undefined;
    mockBlockUser.mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
    renderSheet({ initialStep: 'blockConfirm' });
    await act(async () => {
      press('Block Sam');
      press('Block Sam');
    });
    expect(mockBlockUser).toHaveBeenCalledTimes(1);
    expect(mockBlockUser).toHaveBeenCalledWith('u9');
    await act(async () => {
      release();
    });
  });
});