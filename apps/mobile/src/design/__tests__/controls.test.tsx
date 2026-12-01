import React from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { withSpring } from 'react-native-reanimated';
import { Chip, RangeSlider, SegmentedControl, Sheet, Switch, Text, ThemeProvider } from '..';
import { ThemeContext } from '../ThemeContext';
import { createTheme } from '../theme';
import { haptics } from '../haptics';
import { fillSpan, valueFromDrag } from '../components/RangeSlider';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('../../../test/reanimated');
  const withSpring = jest.fn((...args: Parameters<typeof actual.withSpring>) => actual.withSpring(...args));
  return new Proxy(actual, { get: (target, key) => (key === 'withSpring' ? withSpring : target[key]) });
});
jest.mock('../haptics', () => ({
  haptics: {
    selection: jest.fn(),
    toggle: jest.fn(),
    lightImpact: jest.fn(),
    success: jest.fn(),
    error: jest.fn(),
    tick: jest.fn(),
  },
}));

const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, number | string>;

beforeEach(() => jest.clearAllMocks());

describe('Switch', () => {
  it('is a switch with the checked state, a label and a 44 pt touch height', () => {
    render(<Switch value onValueChange={jest.fn()} accessibilityLabel="Pause" testID="sw" />);
    const sw = screen.getByRole('switch', { name: 'Pause' });
    expect(sw.props.accessibilityState).toMatchObject({ checked: true, disabled: false });
    const track = flat(within(sw).UNSAFE_getAllByType(View)[0].props.style);
    expect(track.width).toBe(51);
    expect(track.height).toBe(31);
    const slop = sw.props.hitSlop;
    expect((track.height as number) + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
  });

  it('toggles with the opposite value and plays the toggle haptic', () => {
    const onValueChange = jest.fn();
    const { rerender } = render(<Switch value={false} onValueChange={onValueChange} accessibilityLabel="Verified" />);
    fireEvent.press(screen.getByRole('switch', { name: 'Verified' }));
    expect(onValueChange).toHaveBeenLastCalledWith(true);
    expect(haptics.toggle).toHaveBeenLastCalledWith(true);
    rerender(<Switch value onValueChange={onValueChange} accessibilityLabel="Verified" />);
    fireEvent.press(screen.getByRole('switch', { name: 'Verified' }));
    expect(onValueChange).toHaveBeenLastCalledWith(false);
    expect(haptics.toggle).toHaveBeenLastCalledWith(false);
  });

  it('also answers a valueChange event (the shape of the native switch)', () => {
    const onValueChange = jest.fn();
    render(<Switch value={false} onValueChange={onValueChange} accessibilityLabel="Soft" testID="sw" />);
    fireEvent(screen.getByTestId('sw'), 'valueChange', true);
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it('disabled blocks the press, reports disabled and never reads as on', () => {
    const onValueChange = jest.fn();
    render(<Switch value onValueChange={onValueChange} disabled accessibilityLabel="Locked" />);
    const sw = screen.getByRole('switch', { name: 'Locked' });
    fireEvent.press(sw);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(haptics.toggle).not.toHaveBeenCalled();
    expect(sw.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('decorative draws only the picture: hidden from assistive tech, no switch role', () => {
    render(<Switch decorative value onValueChange={jest.fn()} accessibilityLabel="x" />);
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('springs when Reduce Motion is off and changes instantly when it is on', () => {
    const springs = withSpring as jest.Mock;
    const { rerender } = render(<Switch value={false} onValueChange={jest.fn()} accessibilityLabel="a" />);
    springs.mockClear();
    rerender(<Switch value onValueChange={jest.fn()} accessibilityLabel="a" />);
    expect(springs).toHaveBeenCalledTimes(1);
    expect(springs.mock.calls[0][0]).toBe(1);
    springs.mockClear();
    const reduced = createTheme('light', true);
    const view = (value: boolean) => (
      <ThemeContext.Provider value={reduced}>
        <Switch value={value} onValueChange={jest.fn()} accessibilityLabel="b" />
      </ThemeContext.Provider>
    );
    const second = render(view(false));
    second.rerender(view(true));
    expect(springs).not.toHaveBeenCalled();
  });
});

describe('Chip', () => {
  const checks = (name: string) =>
    within(screen.getByRole('button', { name })).queryAllByTestId('icon-check', { includeHiddenElements: true });

  it('selected shows the check, unselected does not', () => {
    render(
      <>
        <Chip label="Picked" selected onPress={jest.fn()} />
        <Chip label="Plain" onPress={jest.fn()} />
      </>,
    );
    expect(checks('Picked')).toHaveLength(1);
    expect(checks('Plain')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Picked' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole('button', { name: 'Plain' }).props.accessibilityState).toMatchObject({ selected: false });
  });

  it('selected is terracotta with white text; unselected has a 3:1 outline', () => {
    const { colors } = createTheme('light', false);
    render(
      <>
        <Chip label="Picked" selected onPress={jest.fn()} />
        <Chip label="Plain" onPress={jest.fn()} />
      </>,
    );
    const picked = flat(screen.getByRole('button', { name: 'Picked' }).props.style);
    const plain = flat(screen.getByRole('button', { name: 'Plain' }).props.style);
    expect(picked.backgroundColor).toBe(colors.primary);
    expect(plain.borderColor).toBe(colors.controlOff);
    expect(flat(within(screen.getByRole('button', { name: 'Picked' })).getByText('Picked').props.style).color).toBe(colors.onPrimary);
  });

  it('is at least 32 pt high with a 44 pt touch area, and plays the selection haptic', () => {
    const onPress = jest.fn();
    render(<Chip label="Hiking" onPress={onPress} />);
    const chip = screen.getByRole('button', { name: 'Hiking' });
    expect(flat(chip.props.style).minHeight).toBeGreaterThanOrEqual(32);
    expect(32 + chip.props.hitSlop.top + chip.props.hitSlop.bottom).toBeGreaterThanOrEqual(44);
    fireEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(haptics.selection).toHaveBeenCalledTimes(1);
  });

  it('disabled blocks the press and does not buzz', () => {
    const onPress = jest.fn();
    render(<Chip label="Full" disabled onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Full' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(haptics.selection).not.toHaveBeenCalled();
  });

  it('an emoji is decorative: the name stays the label', () => {
    render(<Chip label="Hiking" emoji="🥾" onPress={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Hiking' })).toBeTruthy();
  });
});

describe('SegmentedControl', () => {
  const segments = [
    { id: 'a', label: 'Basic', testID: 'seg-a' },
    { id: 'b', label: 'Advanced', testID: 'seg-b' },
  ];

  it('is a tablist of tabs with the selected state', () => {
    render(<SegmentedControl segments={segments} value="a" onChange={jest.fn()} accessibilityLabel="Kind" />);
    expect(screen.getByLabelText('Kind').props.accessibilityRole).toBe('tablist');
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByTestId('seg-a').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('seg-b').props.accessibilityState).toMatchObject({ selected: false });
  });

  it('changes on press with one selection haptic; the chosen segment does not buzz again', () => {
    const onChange = jest.fn();
    render(<SegmentedControl segments={segments} value="a" onChange={onChange} accessibilityLabel="Kind" />);
    fireEvent.press(screen.getByTestId('seg-b'));
    expect(onChange).toHaveBeenCalledWith('b');
    expect(haptics.selection).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('seg-a'));
    expect(haptics.selection).toHaveBeenCalledTimes(1);
  });

  it('gives equal-width segments and a thumb of one segment width that moves to the choice', () => {
    render(<SegmentedControl testID="seg" segments={segments} value="b" onChange={jest.fn()} accessibilityLabel="Kind" />);
    fireEvent(screen.getByTestId('seg'), 'layout', { nativeEvent: { layout: { width: 308 } } });
    const thumb = screen.getByTestId('seg-thumb');
    expect(flat(thumb.props.style).width).toBe(150);
    expect(flat(screen.getByTestId('seg-a').props.style).flex).toBe(1);
    expect(flat(screen.getByTestId('seg-b').props.style).flex).toBe(1);
  });

  it('the chosen label sits on a raised surface thumb in the text colour; the others are secondary', () => {
    const { colors } = createTheme('light', false);
    render(<SegmentedControl segments={segments} value="a" onChange={jest.fn()} accessibilityLabel="Kind" />);
    expect(flat(screen.getByText('Basic').props.style).color).toBe(colors.text);
    expect(flat(screen.getByText('Advanced').props.style).color).toBe(colors.textSecondary);
  });
});

describe('RangeSlider', () => {
  const setup = (props: Partial<React.ComponentProps<typeof RangeSlider>> = {}) => {
    const onChange = jest.fn();
    render(
      <ThemeProvider scheme="light">
        <RangeSlider
          testID="rs"
          min={18}
          max={80}
          low={25}
          high={34}
          heading="25–34"
          lowLabel="Minimum age"
          highLabel="Maximum age"
          onChange={onChange}
          {...props}
        />
      </ThemeProvider>,
    );
    // 328 wide: 28 pt thumb leaves 300 pt of travel
    fireEvent(screen.getByTestId('rs-area'), 'layout', { nativeEvent: { layout: { width: 328 } } });
    return { onChange };
  };

  it('shows the live value as the heading above the track', () => {
    setup();
    expect(screen.getByTestId('rs-value').props.children).toBe('25–34');
  });

  it('thumbs are 28 pt with a 48 pt touch area', () => {
    setup();
    const hit = flat(screen.getByTestId('rs-low').props.style);
    expect(hit.width).toBe(48);
    expect(hit.height).toBe(48);
    const knob = flat(within(screen.getByTestId('rs-low')).UNSAFE_getAllByType(View)[0].props.style);
    expect(knob.width).toBe(28);
  });

  it('two thumbs: the fill starts at the lower thumb and ends at the upper', () => {
    setup();
    const span = (34 - 25) / (80 - 18);
    const fill = flat(screen.getByTestId('rs-fill').props.style);
    expect(fill.left).toBeCloseTo(((25 - 18) / (80 - 18)) * 300, 5);
    expect(fill.width).toBeCloseTo(span * 300, 5);
  });

  it('one thumb: the fill starts exactly at the left end of the track, with no gap', () => {
    setup({ singleThumb: true, min: 1, max: 100, low: 1, high: 40, heading: 'Up to 40 km', lowLabel: 'Distance', highLabel: 'Distance' });
    const track = flat(screen.getByTestId('rs-track').props.style);
    const fill = flat(screen.getByTestId('rs-fill').props.style);
    expect(fill.left).toBe(0);
    expect(fill.width).toBeCloseTo(((40 - 1) / (100 - 1)) * 300, 5);
    expect(track.left).toBe(14);
    expect(track.width).toBe(300);
    expect(screen.queryByTestId('rs-low')).toBeNull();
  });

  it('fillSpan puts the fill at the lower bound in both modes and never goes negative', () => {
    expect(fillSpan(1, 1, 1, 100, 300, true)).toEqual({ left: 0, width: 0 });
    expect(fillSpan(1, 100, 1, 100, 300, true)).toEqual({ left: 0, width: 300 });
    expect(fillSpan(18, 80, 18, 80, 300, false)).toEqual({ left: 0, width: 300 });
    expect(fillSpan(50, 30, 0, 100, 200, false).width).toBe(0);
  });

  it('each thumb is adjustable and answers increment and decrement', () => {
    const { onChange } = setup();
    const high = screen.getByTestId('rs-high');
    expect(high.props.accessibilityRole).toBe('adjustable');
    expect(high.props.accessibilityValue).toEqual({ min: 18, max: 80, now: 34, text: '34' });
    expect(high.props.accessibilityActions).toEqual([{ name: 'increment' }, { name: 'decrement' }]);
    fireEvent(high, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenLastCalledWith('max', 35);
    fireEvent(screen.getByTestId('rs-low'), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onChange).toHaveBeenLastCalledWith('min', 24);
  });

  it('the top end stays at the cap', () => {
    const { onChange } = setup({ high: 80 });
    fireEvent(screen.getByTestId('rs-high'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenLastCalledWith('max', 80);
  });

  it('a disabled slider says so and has no terracotta fill', () => {
    setup({ disabled: true });
    expect(screen.getByTestId('rs-high').props.accessibilityState).toMatchObject({ disabled: true });
    expect(flat(screen.getByTestId('rs-fill').props.style).backgroundColor).not.toBe(createTheme('light', false).colors.primary);
  });

  it('the inactive track is the 3:1 control token, the active one terracotta', () => {
    const { colors } = createTheme('light', false);
    setup();
    expect(flat(screen.getByTestId('rs-track').props.style).backgroundColor).toBe(colors.controlOff);
    expect(flat(screen.getByTestId('rs-fill').props.style).backgroundColor).toBe(colors.primary);
  });

  it('a drag plays one step haptic per value crossed, none while the value holds', () => {
    const { onChange } = setup();
    const thumb = screen.getByTestId('rs-high');
    // a one-finger touch history, as the responder system hands it to PanResponder
    const touch = (x: number, previous: number, stamp: number) => ({
      touchHistory: {
        touchBank: [
          {
            touchActive: true,
            startPageX: 100,
            startPageY: 0,
            startTimeStamp: 1,
            currentPageX: x,
            currentPageY: 0,
            currentTimeStamp: stamp,
            previousPageX: previous,
            previousPageY: 0,
            previousTimeStamp: stamp - 1,
          },
        ],
        numberActiveTouches: 1,
        indexOfSingleActiveTouch: 0,
        mostRecentTimeStamp: stamp,
      },
    });
    fireEvent(thumb, 'responderGrant', touch(100, 100, 1));
    fireEvent(thumb, 'responderMove', touch(130, 100, 2));
    expect(onChange).toHaveBeenLastCalledWith('max', 40);
    expect(haptics.tick).toHaveBeenCalledTimes(1);
    fireEvent(thumb, 'responderMove', touch(131, 130, 3));
    expect(haptics.tick).toHaveBeenCalledTimes(1);
    fireEvent(thumb, 'responderMove', touch(200, 131, 4));
    expect(onChange).toHaveBeenLastCalledWith('max', 55);
    expect(haptics.tick).toHaveBeenCalledTimes(2);
  });

  it('valueFromDrag still snaps to the step inside the range', () => {
    expect(valueFromDrag(50, 100, 200, 0, 100, 1)).toBe(100);
    expect(valueFromDrag(50, 40, 200, 0, 100, 5)).toBe(70);
  });
});

describe('Sheet', () => {
  const original = Platform.OS;
  afterEach(() => {
    Platform.OS = original;
  });

  it('draws a 36 x 5 handle', () => {
    render(
      <Sheet visible onClose={jest.fn()} title="Pick">
        <Text>body</Text>
      </Sheet>,
    );
    const handle = flat(screen.getByTestId('sheet-handle').props.style);
    expect(handle.width).toBe(36);
    expect(handle.height).toBe(5);
  });

  it.each(['android', 'ios'] as const)('stays keyboard aware on %s (padding, also on Android edge to edge)', (os) => {
    Platform.OS = os;
    render(
      <Sheet visible onClose={jest.fn()} title="Pick">
        <Text>body</Text>
      </Sheet>,
    );
    const avoiding = screen.UNSAFE_getByType(KeyboardAvoidingView);
    expect(avoiding.props.behavior).toBe('padding');
  });
});
