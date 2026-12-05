import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { chatApi } from '../../../api/chat';
import { ThemeProvider, ToastProvider } from '../../../design';
import { ReadReceiptsRow } from '../ReadReceiptsRow';

jest.mock('../../../api/chat', () => ({
  chatApi: { getSettings: jest.fn(), updateSettings: jest.fn() },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const get =chatApi.getSettings as jest.Mock;
const update = chatApi.updateSettings as jest.Mock;

const mount = async () => {
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <ToastProvider>
          <ReadReceiptsRow />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  await act(async () => {});
};

const row = () => screen.getByRole('switch', { name: 'Read receipts' });

beforeEach(() => jest.clearAllMocks());

describe('ReadReceiptsRow', () => {
  it('loads the setting and explains it in one line', async () => {
    get.mockResolvedValue({ readReceipts: false });
    await mount();
    expect(row().props.accessibilityState.checked).toBe(false);
    expect(screen.getByText("When off, you don't send or see read receipts.")).toBeTruthy();
  });

  it('shows a retry line when the setting cannot be loaded, and loads on tap', async () => {
    get.mockRejectedValueOnce(new Error('500')).mockResolvedValueOnce({ readReceipts: true });
    await mount();
    expect(screen.getByText("Couldn't load this setting. Tap to try again.")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Read receipts' }));
    });
    expect(get).toHaveBeenCalledTimes(2);
    expect(row().props.accessibilityState.checked).toBe(true);
  });

  it('saves a change with PATCH /chat/settings', async () => {
    get.mockResolvedValue({ readReceipts: true });
    update.mockResolvedValue({ readReceipts: false });
    await mount();
    await act(async () => {
      fireEvent.press(row());
    });
    expect(update).toHaveBeenCalledWith({ readReceipts: false });
    expect(row().props.accessibilityState.checked).toBe(false);
  });

  it('puts the switch back and says so when saving fails', async () => {
    get.mockResolvedValue({ readReceipts: true });
    update.mockRejectedValue(new Error('500'));
    await mount();
    await act(async () => {
      fireEvent.press(row());
    });
    expect(row().props.accessibilityState.checked).toBe(true);
    expect(screen.getByText('Could not save your choice. Please try again.')).toBeTruthy();
  });
});
