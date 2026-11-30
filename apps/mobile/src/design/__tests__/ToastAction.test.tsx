import React from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Button, ThemeProvider, ToastProvider, useToast } from '..';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('react-native-screens', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: MockView } = require('react-native');
  return {
    ...jest.requireActual('react-native-screens'),
    FullWindowOverlay: ({ children }: { children: React.ReactNode }) => (
      <MockView testID="full-window-overlay">{children}</MockView>
    ),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const onUndo = jest.fn();

function Trigger({ withAction }: { withAction: boolean }) {
  const toast = useToast();
  return (
    <Button
      label="show"
      onPress={() =>
        toast.show({
          message: 'Photo removed',
          durationMs: 5000,
          action: withAction ? { label: 'Undo', onPress: onUndo } : undefined,
        })
      }
    />
  );
}

const setup = (withAction: boolean) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <ToastProvider>
          <Trigger withAction={withAction} />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );

describe('Toast action', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    onUndo.mockClear();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('lets touches reach the action (box-none host) and keeps a 44pt target', () => {
    setup(true);
    fireEvent.press(screen.getByRole('button', { name: 'show' }));
    expect(screen.getByTestId('toast-host').props.pointerEvents).toBe('box-none');
    const flat = Object.assign({}, ...[screen.getByRole('button', { name: 'Undo' }).props.style].flat(3));
    expect(flat.minHeight).toBeGreaterThanOrEqual(44);
    expect(flat.minWidth).toBeGreaterThanOrEqual(44);
  });

  it('pressing the action hides the toast and calls onPress once', () => {
    setup(true);
    fireEvent.press(screen.getByRole('button', { name: 'show' }));
    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Photo removed')).toBeNull();
    act(() => {
      jest.advanceTimersByTime(6000);
    });
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('on iOS the announcement includes the action', () => {
    const original = Platform.OS;
    Platform.OS = 'ios';
    setup(true);
    fireEvent.press(screen.getByRole('button', { name: 'show' }));
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Photo removed. Undo');
    Platform.OS = original;
  });

  it('without an action the host still lets every touch through', () => {
    setup(false);
    fireEvent.press(screen.getByRole('button', { name: 'show' }));
    expect(screen.getByTestId('toast-host').props.pointerEvents).toBe('none');
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('the action disappears with the toast when it expires', () => {
    setup(true);
    fireEvent.press(screen.getByRole('button', { name: 'show' }));
    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(onUndo).not.toHaveBeenCalled();
  });
});
