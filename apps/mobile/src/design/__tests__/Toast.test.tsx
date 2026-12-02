import React from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Button, Text, ThemeProvider, ToastProvider, useToast } from '..';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
// The native overlay view does not exist in jest: a plain marked View stands in for it.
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

type ToastOptions = Parameters<ReturnType<typeof useToast>['show']>[0];

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function Trigger({ opts }: { opts: ToastOptions[] }) {
  const toast = useToast();
  return (
    <>
      {opts.map((o) => (
        <Button key={o.message} label={`show ${o.message}`} onPress={() => toast.show(o)} />
      ))}
    </>
  );
}

const setup = (opts: ToastOptions[]) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <ToastProvider>
          <Trigger opts={opts} />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe('Toast', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    (AccessibilityInfo.announceForAccessibility as jest.Mock).mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('shows the message in a polite live region', () => {
    setup([{ message: 'Saved' }]);
    expect(screen.queryByTestId('toast')).toBeNull();
    press('show Saved');
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(screen.getByTestId('toast').props.accessibilityLiveRegion).toBe('polite');
  });

  it('hides itself after 4000 ms by default', () => {
    setup([{ message: 'Saved' }]);
    press('show Saved');
    act(() => {
      jest.advanceTimersByTime(3999);
    });
    expect(screen.getByText('Saved')).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('honours a custom duration', () => {
    setup([{ message: 'Quick', durationMs: 1000 }]);
    press('show Quick');
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByText('Quick')).toBeNull();
  });

  it('a second toast replaces the first and restarts the timer', () => {
    setup([{ message: 'First' }, { message: 'Second', tone: 'error' }]);
    press('show First');
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    press('show Second');
    expect(screen.queryByText('First')).toBeNull();
    expect(screen.getAllByTestId('toast')).toHaveLength(1);
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(screen.getByText('Second')).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByText('Second')).toBeNull();
  });

  it('ignores an empty message', () => {
    setup([{ message: ' ' }]);
    press('show');
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('sits below the status bar (safe-area top)', () => {
    setup([{ message: 'Saved' }]);
    press('show Saved');
    const flat = Object.assign({}, ...[screen.getByTestId('toast-host').props.style].flat(3));
    expect(flat.top).toBe(47 + 8);
  });

  it('slides in normally, and not under Reduce Motion', async () => {
    setup([{ message: 'Saved' }]);
    await act(async () => {});
    press('show Saved');
    expect(screen.getByTestId('toast').props.entering).toBeDefined();
    screen.unmount();

    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    setup([{ message: 'Saved' }]);
    await act(async () => {});
    press('show Saved');
    expect(screen.getByTestId('toast').props.entering).toBeUndefined();
  });

  it('is a harmless no-op without a provider', () => {
    function Lone() {
      useToast().show({ message: 'nobody listens' });
      return <Text>mounted</Text>;
    }
    render(<Lone />);
    expect(screen.getByText('mounted')).toBeTruthy();
    expect(screen.queryByText('nobody listens')).toBeNull();
  });

  describe('per platform', () => {
    it('iOS: draws in the full-window overlay (above native modal screens) and announces', () => {
      jest.replaceProperty(Platform, 'OS', 'ios');
      setup([{ message: 'Saved' }]);
      press('show Saved');
      const overlay = screen.getByTestId('full-window-overlay');
      expect(overlay).toContainElement(screen.getByTestId('toast'));
      expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Saved');
    });

    it('Android: a plain overlay, no announcement (the live region speaks)', () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      setup([{ message: 'Saved' }]);
      press('show Saved');
      expect(screen.queryByTestId('full-window-overlay')).toBeNull();
      expect(screen.getByTestId('toast')).toBeTruthy();
      expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
    });
  });
});

