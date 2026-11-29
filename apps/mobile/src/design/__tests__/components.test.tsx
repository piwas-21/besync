import React from 'react';
import { AccessibilityInfo, Modal } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { withSpring } from 'react-native-reanimated';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  PressableScale,
  Sheet,
  Skeleton,
  Text,
  ThemeProvider,
  ToastProvider,
  useTheme,
  useToast,
} from '..';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { ...actual, __esModule: true, withSpring: jest.fn(actual.withSpring) };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

function Probe() {
  const t = useTheme();
  return <Text>{`${t.scheme}:${t.reduceMotion}`}</Text>;
}

describe('Button', () => {
  it('renders label and fires onPress', () => {
    const onPress = jest.fn();
    render(<Button label="Continue" onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('disabled blocks press and sets state', () => {
    const onPress = jest.fn();
    render(<Button label="Continue" onPress={onPress} disabled />);
    const b = screen.getByRole('button', { name: 'Continue' });
    fireEvent.press(b);
    expect(onPress).not.toHaveBeenCalled();
    expect(b.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('loading is busy, blocks press and hides the label', () => {
    const onPress = jest.fn();
    render(<Button label="Save" onPress={onPress} loading />);
    const b = screen.getByRole('button', { name: 'Save' });
    fireEvent.press(b);
    expect(onPress).not.toHaveBeenCalled();
    expect(b.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(screen.queryByText('Save')).toBeNull();
  });

  it('keeps a minimum 44pt height for both sizes', () => {
    render(
      <>
        <Button label="Medium" onPress={jest.fn()} />
        <Button label="Small" onPress={jest.fn()} size="sm" variant="quiet" icon="check" />
      </>,
    );
    const minHeightOf = (name: string) => {
      const flat = Object.assign({}, ...[screen.getByRole('button', { name }).props.style].flat(4).filter(Boolean));
      return flat.minHeight as number;
    };
    expect(minHeightOf('Medium')).toBe(52);
    expect(minHeightOf('Small')).toBeGreaterThanOrEqual(44);
  });
});

describe('Chip', () => {
  it('exposes selected state and presses', () => {
    const onPress = jest.fn();
    render(<Chip label="Marriage" selected onPress={onPress} />);
    const c = screen.getByRole('button', { name: 'Marriage' });
    expect(c.props.accessibilityState).toMatchObject({ selected: true });
    fireEvent.press(c);
    expect(onPress).toHaveBeenCalled();
  });
});

describe('Badge, Text, Card, Icon, Skeleton', () => {
  it('Badge renders its label', () => {
    render(<Badge label="Verified" variant="verified" />);
    expect(screen.getByText('Verified')).toBeTruthy();
  });

  it('Text applies variant size and clamps scaling', () => {
    render(<Text variant="display">Hello</Text>);
    const node = screen.getByText('Hello');
    const flat = Object.assign({}, ...[node.props.style].flat(3));
    expect(flat.fontSize).toBe(34);
    expect(node.props.maxFontSizeMultiplier).toBe(1.6);
    expect(node.props.allowFontScaling).toBe(true);
  });

  it('Card padding option', () => {
    render(<Card padding="lg" testID="card"><Text>x</Text></Card>);
    const flat = Object.assign({}, ...[screen.getByTestId('card').props.style].flat(3));
    expect(flat.padding).toBe(24);
  });

  it('Card renders children and Icon hides without a label', () => {
    render(
      <Card tone="vault">
        <Text>Inside</Text>
        <Icon name="lock" label="Locked" />
      </Card>,
    );
    expect(screen.getByText('Inside')).toBeTruthy();
    expect(screen.getByLabelText('Locked')).toBeTruthy();
  });

  it('Skeleton is hidden from accessibility', () => {
    const { toJSON } = render(<Skeleton />);
    expect(JSON.stringify(toJSON())).toContain('accessibilityElementsHidden');
  });
});

describe('EmptyState', () => {
  it('renders both actions', () => {
    const a = jest.fn();
    const b = jest.fn();
    render(
      <EmptyState title="Nothing yet" body="Come back soon" primaryAction={{ label: 'Refresh', onPress: a }} secondaryAction={{ label: 'Settings', onPress: b }} />,
    );
    expect(screen.getByText('Nothing yet')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Refresh' }));
    fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
    expect(a).toHaveBeenCalled();
    expect(b).toHaveBeenCalled();
  });
});

describe('Sheet', () => {
  afterEach(() => jest.restoreAllMocks());

  it('renders its title and content when visible', () => {
    render(
      <Sheet visible onClose={jest.fn()} title="Send a Sync Signal">
        <Text>Sheet body</Text>
      </Sheet>,
    );
    expect(screen.getByRole('header', { name: 'Send a Sync Signal' })).toBeTruthy();
    expect(screen.getByText('Sheet body')).toBeTruthy();
  });

  it('renders nothing when not visible', () => {
    render(
      <Sheet visible={false} onClose={jest.fn()} title="Hidden">
        <Text>Sheet body</Text>
      </Sheet>,
    );
    expect(screen.queryByText('Hidden')).toBeNull();
    expect(screen.queryByText('Sheet body')).toBeNull();
  });

  it('closes through the labelled Close button', () => {
    const onClose = jest.fn();
    render(
      <Sheet visible onClose={onClose} title="Report">
        <Text>Body</Text>
      </Sheet>,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses a custom close label', () => {
    render(
      <Sheet visible onClose={jest.fn()} title="Report" closeLabel="Close report">
        <Text>Body</Text>
      </Sheet>,
    );
    expect(screen.getByRole('button', { name: 'Close report' })).toBeTruthy();
  });

  it('slides in normally', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    render(
      <ThemeProvider scheme="light">
        <Sheet visible onClose={jest.fn()} title="Motion">
          <Text>Body</Text>
        </Sheet>
      </ThemeProvider>,
    );
    await act(async () => {});
    expect(screen.UNSAFE_getByType(Modal).props.animationType).toBe('slide');
  });

  it('does not animate under Reduce Motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    render(
      <ThemeProvider scheme="light">
        <Sheet visible onClose={jest.fn()} title="Motion">
          <Text>Body</Text>
        </Sheet>
      </ThemeProvider>,
    );
    await act(async () => {});
    expect(screen.UNSAFE_getByType(Modal).props.animationType).toBe('none');
  });
});

describe('theme and reduce motion', () => {
  afterEach(() => jest.restoreAllMocks());

  it('override prop wins over system scheme', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    render(
      <ThemeProvider scheme="dark">
        <Probe />
      </ThemeProvider>,
    );
    expect(await screen.findByText('dark:false')).toBeTruthy();
  });

  it('PressableScale does not animate when reduce motion is on', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const timing = withSpring as jest.Mock;
    render(
      <ThemeProvider scheme="light">
        <PressableScale accessibilityRole="button" accessibilityLabel="Tap" onPress={jest.fn()}>
          <Text>Tap</Text>
        </PressableScale>
      </ThemeProvider>,
    );
    await act(async () => {});
    timing.mockClear();
    fireEvent(screen.getByRole('button', { name: 'Tap' }), 'pressIn');
    expect(timing).not.toHaveBeenCalled();
  });

  it('PressableScale animates when reduce motion is off', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const timing = withSpring as jest.Mock;
    render(
      <ThemeProvider scheme="light">
        <PressableScale accessibilityRole="button" accessibilityLabel="Tap" onPress={jest.fn()}>
          <Text>Tap</Text>
        </PressableScale>
      </ThemeProvider>,
    );
    await act(async () => {});
    timing.mockClear();
    fireEvent(screen.getByRole('button', { name: 'Tap' }), 'pressIn');
    expect(timing).toHaveBeenCalled();
  });

  it('commit haptic fires on press, none by default', () => {
    const onPress = jest.fn();
    render(
      <>
        <Button label="Send" onPress={onPress} haptic="commit" />
        <Button label="Plain" onPress={onPress} />
      </>,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole('button', { name: 'Plain' }));
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('selection haptic uses the light tick', () => {
    render(<PressableScale accessibilityRole="button" accessibilityLabel="Pick" haptic="selection" onPress={jest.fn()}><Text>Pick</Text></PressableScale>);
    fireEvent.press(screen.getByRole('button', { name: 'Pick' }));
    expect(Haptics.selectionAsync).toHaveBeenCalled();
  });
});

describe('Toast', () => {
  type ToastOptions = Parameters<ReturnType<typeof useToast>['show']>[0];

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
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
        <ThemeProvider scheme="light">
          <ToastProvider>
            <Trigger opts={opts} />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>,
    );

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('shows the message in a polite live region and announces it', () => {
    setup([{ message: 'Saved' }]);
    expect(screen.queryByTestId('toast')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'show Saved' }));
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(screen.getByTestId('toast').props.accessibilityLiveRegion).toBe('polite');
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Saved');
  });

  it('sits below the status bar (safe-area top)', () => {
    setup([{ message: 'Saved' }]);
    fireEvent.press(screen.getByRole('button', { name: 'show Saved' }));
    const host = screen.getByTestId('toast-host');
    const flat = Object.assign({}, ...[host.props.style].flat(3));
    expect(flat.top).toBe(47 + 8);
  });

  it('hides itself after 4000 ms by default', () => {
    setup([{ message: 'Saved' }]);
    fireEvent.press(screen.getByRole('button', { name: 'show Saved' }));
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
    fireEvent.press(screen.getByRole('button', { name: 'show Quick' }));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByText('Quick')).toBeNull();
  });

  it('a second toast replaces the first and restarts the timer', () => {
    setup([{ message: 'First' }, { message: 'Second', tone: 'error' }]);
    fireEvent.press(screen.getByRole('button', { name: 'show First' }));
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    fireEvent.press(screen.getByRole('button', { name: 'show Second' }));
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
    fireEvent.press(screen.getByRole('button', { name: 'show' }));
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('slides in normally, and not under Reduce Motion', async () => {
    setup([{ message: 'Saved' }]);
    await act(async () => {});
    fireEvent.press(screen.getByRole('button', { name: 'show Saved' }));
    expect(screen.getByTestId('toast').props.entering).toBeDefined();
    screen.unmount();

    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    setup([{ message: 'Saved' }]);
    await act(async () => {});
    fireEvent.press(screen.getByRole('button', { name: 'show Saved' }));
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
});

