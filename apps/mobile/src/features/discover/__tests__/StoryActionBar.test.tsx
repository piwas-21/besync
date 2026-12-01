import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { withSpring } from 'react-native-reanimated';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('../../../../test/reanimated');
  return { ...actual, withSpring: jest.fn(actual.withSpring) };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
}));

import { ThemeProvider, lightColors } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import { StoryActionBar } from '../StoryActionBar';
import { ACTION_GAP, ACTION_SIZE, SIGNAL_SIZE } from '../layout';

const handlers = () => ({ onPass: jest.fn(), onLike: jest.fn(), onSignal: jest.fn() });

const renderBar = (props: Partial<React.ComponentProps<typeof StoryActionBar>> = {}) => {
  const h = handlers();
  render(
    <ThemeProvider scheme="light">
      <StoryActionBar name="Mila" {...h} {...props} />
    </ThemeProvider>,
  );
  return h;
};

const style = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

describe('StoryActionBar: three round floating buttons', () => {
  it('has exactly three buttons, in the order Not for me, Sync Signal, Like', () => {
    renderBar();
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.props.accessibilityLabel)).toEqual([
      'Not for me',
      'Send a Sync Signal',
      'Like Mila',
    ]);
  });

  it('sizes them 60, 52 and 60, all fully round', () => {
    renderBar();
    for (const [id, size] of [
      ['action-pass', ACTION_SIZE],
      ['action-signal', SIGNAL_SIZE],
      ['action-like', ACTION_SIZE],
    ] as const) {
      expect(style(id)).toMatchObject({ width: size, height: size, borderRadius: 999 });
    }
    expect([ACTION_SIZE, SIGNAL_SIZE, ACTION_SIZE]).toEqual([60, 52, 60]);
  });

  it('centres the row with one equal gap between the buttons, and no bar behind them', () => {
    renderBar();
    const row = screen.getByTestId('action-row');
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: ACTION_GAP,
    });
    const bar = style('story-action-bar');
    expect(bar.backgroundColor).toBeUndefined();
    expect(bar.borderTopWidth).toBeUndefined();
  });

  it('fills Pass with the surface, Sync Signal with gold and Like with terracotta, one shadow for all', () => {
    renderBar();
    expect(style('action-pass').backgroundColor).toBe(lightColors.surface);
    expect(style('action-signal').backgroundColor).toBe(lightColors.accent);
    expect(style('action-like').backgroundColor).toBe(lightColors.primary);
    const shadows = ['action-pass', 'action-signal', 'action-like'].map((id) => style(id).shadowOffset);
    expect(new Set(shadows.map((s) => JSON.stringify(s))).size).toBe(1);
  });

  it('shrinks to 0.94 with a spring on press and springs back to 1 on release', () => {
    renderBar();
    const spring = withSpring as jest.Mock;
    for (const id of ['action-pass', 'action-signal', 'action-like']) {
      spring.mockClear();
      fireEvent(screen.getByTestId(id), 'pressIn');
      expect(spring.mock.calls[0]![0]).toBe(0.94);
      fireEvent(screen.getByTestId(id), 'pressOut');
      expect(spring.mock.calls[1]![0]).toBe(1);
    }
  });

  it('calls the right handler for each button', () => {
    const h = renderBar();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    fireEvent.press(screen.getByRole('button', { name: 'Send a Sync Signal' }));
    fireEvent.press(screen.getByRole('button', { name: 'Like Mila' }));
    expect(h.onPass).toHaveBeenCalledTimes(1);
    expect(h.onSignal).toHaveBeenCalledTimes(1);
    expect(h.onLike).toHaveBeenCalledTimes(1);
  });

  it('ticks on Not for me and Like, and gives a light impact on the Sync Signal', () => {
    renderBar();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    fireEvent.press(screen.getByRole('button', { name: 'Like Mila' }));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(2);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Send a Sync Signal' }));
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  });

  it('has no visible text labels, but a long press names the button until it is released', () => {
    renderBar();
    expect(screen.queryByText('Not for me')).toBeNull();
    expect(screen.queryByText('Sync Signal')).toBeNull();
    fireEvent(screen.getByTestId('action-signal'), 'longPress');
    expect(within(screen.getByTestId('action-signal-tooltip')).getByText('Sync Signal')).toBeTruthy();
    fireEvent(screen.getByTestId('action-signal'), 'pressOut');
    expect(screen.queryByTestId('action-signal-tooltip')).toBeNull();
    fireEvent(screen.getByTestId('action-pass'), 'longPress');
    expect(screen.getByText('Not for me')).toBeTruthy();
    fireEvent(screen.getByTestId('action-like'), 'longPress');
    expect(screen.queryByTestId('action-pass-tooltip')).toBeNull();
    expect(screen.getByText('Like')).toBeTruthy();
  });

  it('says the same in Dutch', () => {
    setLocaleForTests('nl');
    renderBar();
    expect(screen.getByRole('button', { name: 'Niet voor mij' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Like Mila' })).toBeTruthy();
  });
});

describe('StoryActionBar: the undo pill', () => {
  const undo = { name: 'Mila', seq: 1, onUndo: jest.fn(), onExpire: jest.fn() };

  it('floats centred above the buttons, as a pill, inside the bar', () => {
    renderBar({ undo });
    const pill = within(screen.getByTestId('story-action-bar')).getByTestId('undo-toast');
    expect(StyleSheet.flatten(pill.props.style)).toMatchObject({ alignSelf: 'center', borderRadius: 999 });
    expect(screen.getByText('Passed on Mila')).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(4);
  });

  it('is absent without a pass to take back', () => {
    renderBar();
    expect(screen.queryByTestId('undo-toast')).toBeNull();
  });
});
