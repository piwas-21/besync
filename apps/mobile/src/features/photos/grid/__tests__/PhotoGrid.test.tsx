import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import type { PhotoRecord } from '../../../../api/photos';
import { ThemeContext } from '../../../../design/ThemeContext';
import { createTheme } from '../../../../design';
import { setLocaleForTests } from '../../../../i18n';

// The real library needs the UI thread; a stand-in renders the slots and exposes the props it got.
const mockGridProps: { current: Record<string, unknown> } = { current: {} };
jest.mock('react-native-sortables', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, View } = require('react-native');
  const Grid = (props: {
    data: { key: string }[];
    renderItem: (info: { item: { key: string }; index: number }) => React.ReactNode;
  }) => {
    mockGridProps.current = props as unknown as Record<string, unknown>;
    return (
      <View testID="sortable-grid">
        {props.data.map((item, index) => (
          <View key={item.key}>{props.renderItem({ item, index })}</View>
        ))}
      </View>
    );
  };
  const Touchable = ({ onTap, children, ...rest }: { onTap?: () => void; children: React.ReactNode }) => (
    <Pressable onPress={onTap} {...rest}>
      {children}
    </Pressable>
  );
  const Handle = ({ mode, children }: { mode?: string; children: React.ReactNode }) => (
    <View testID={`handle-${mode ?? 'draggable'}`}>{children}</View>
  );
  return { __esModule: true, default: { Grid, Touchable, Handle } };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));

import { PhotoGrid } from '../PhotoGrid';

const photo = (id: string, order: number): PhotoRecord => ({
  id,
  url: `https://cdn/${id}.jpg`,
  isPrimary: order === 0,
  isLive: true,
  order,
  createdAt: '2026-01-01T00:00:00Z',
});

const three = [photo('a', 0), photo('b', 1), photo('c', 2)];

const handlers = () => ({
  onDrop: jest.fn(),
  onOpenPhoto: jest.fn(),
  onAddPhoto: jest.fn(),
  onMove: jest.fn(),
  onMakeMain: jest.fn(),
  onRemove: jest.fn(),
});

const renderGrid = (
  over: Partial<React.ComponentProps<typeof PhotoGrid>> = {},
  reduceMotion = false,
  h = handlers(),
) => {
  render(
    <ThemeContext.Provider value={createTheme('light', reduceMotion)}>
      <PhotoGrid photos={three} busyId={null} uploading={false} layoutVersion={0} {...h} {...over} />
    </ThemeContext.Provider>,
  );
  return h;
};

beforeEach(() => {
  setLocaleForTests('en');
  jest.clearAllMocks();
});
afterEach(() => setLocaleForTests(null));

describe('PhotoGrid', () => {
  it('has six slots: three photos, three soft plus tiles, one Main label', () => {
    renderGrid();
    expect(screen.getByLabelText('Photo 1 of 3, main photo')).toBeTruthy();
    expect(screen.getByLabelText('Photo 2 of 3')).toBeTruthy();
    expect(screen.getByLabelText('Photo 3 of 3')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add a photo' })).toHaveLength(3);
    expect(screen.getAllByText('Main')).toHaveLength(1);
  });

  it('puts no buttons on the photos themselves', () => {
    renderGrid();
    expect(screen.queryByLabelText(/Delete photo/)).toBeNull();
    expect(screen.queryByLabelText(/Move photo/)).toBeNull();
    expect(screen.queryByLabelText(/Make photo/)).toBeNull();
  });

  it('filled tiles sit in a draggable handle, empty slots in a fixed-order one', () => {
    renderGrid();
    expect(screen.getAllByTestId('handle-fixed-order')).toHaveLength(3);
    const draggable = screen.getAllByTestId('handle-draggable');
    expect(draggable).toHaveLength(3);
    for (const label of ['Photo 1 of 3, main photo', 'Photo 2 of 3', 'Photo 3 of 3']) {
      const tile = screen.getByLabelText(label);
      expect(draggable.some((h) => within(h).queryByLabelText(label) === tile)).toBe(true);
    }
  });

  it('ignores the tap that is just the release of a lift', () => {
    jest.useFakeTimers();
    const h = renderGrid();
    (mockGridProps.current.onDragStart as () => void)();
    jest.advanceTimersByTime(300);
    fireEvent.press(screen.getByLabelText('Photo 2 of 3'));
    expect(h.onOpenPhoto).not.toHaveBeenCalled();
    jest.advanceTimersByTime(700);
    fireEvent.press(screen.getByLabelText('Photo 2 of 3'));
    expect(h.onOpenPhoto).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('a screen reader double tap (activate) opens the photo sheet', () => {
    const h = renderGrid();
    fireEvent(screen.getByLabelText('Photo 3 of 3'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    expect(h.onOpenPhoto).toHaveBeenCalledWith(three[2], 2);
  });

  it('configures a three-column grid with a long-press lift and its own haptics', () => {
    renderGrid();
    expect(mockGridProps.current).toMatchObject({
      columns: 3,
      customHandle: true,
      hapticsEnabled: false,
      dragActivationDelay: 250,
      overDrag: 'none',
    });
    expect(mockGridProps.current.activeItemScale).toBeGreaterThan(1);
  });

  it('under Reduce Motion there is no lift scale and no animation', () => {
    renderGrid({}, true);
    expect(mockGridProps.current).toMatchObject({
      activeItemScale: 1,
      activationAnimationDuration: 0,
      dropAnimationDuration: 0,
    });
  });

  it('tapping a photo opens its sheet, tapping a plus tile adds a photo', () => {
    const h = renderGrid();
    fireEvent.press(screen.getByLabelText('Photo 2 of 3'));
    expect(h.onOpenPhoto).toHaveBeenCalledWith(three[1], 1);
    fireEvent.press(screen.getAllByRole('button', { name: 'Add a photo' })[0]);
    expect(h.onAddPhoto).toHaveBeenCalledTimes(1);
  });

  it('gives screen readers move, make main and remove without dragging', () => {
    const h = renderGrid();
    const middle = screen.getByLabelText('Photo 2 of 3');
    expect(middle.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual([
      'activate',
      'moveEarlier',
      'moveLater',
      'makeMain',
      'remove',
    ]);
    const act = (node: typeof middle, actionName: string) =>
      fireEvent(node, 'accessibilityAction', { nativeEvent: { actionName } });
    act(middle, 'moveEarlier');
    act(middle, 'moveLater');
    act(middle, 'makeMain');
    act(middle, 'remove');
    expect(h.onMove).toHaveBeenNthCalledWith(1, 'b', -1);
    expect(h.onMove).toHaveBeenNthCalledWith(2, 'b', 1);
    expect(h.onMakeMain).toHaveBeenCalledWith('b');
    expect(h.onRemove).toHaveBeenCalledWith('b');
  });

  it('offers no impossible action at the edges and none to make the main photo main', () => {
    renderGrid();
    const names = (label: string) =>
      screen.getByLabelText(label).props.accessibilityActions.map((a: { name: string }) => a.name);
    expect(names('Photo 1 of 3, main photo')).toEqual(['activate', 'moveLater', 'remove']);
    expect(names('Photo 3 of 3')).toEqual(['activate', 'moveEarlier', 'makeMain', 'remove']);
  });

  it('a drop reports all slot keys with haptics: lift, slot change, success', () => {
    const h = renderGrid();
    (mockGridProps.current.onDragStart as () => void)();
    (mockGridProps.current.onOrderChange as () => void)();
    (mockGridProps.current.onDragEnd as (p: { data: { key: string }[] }) => void)({
      data: [{ key: 'b' }, { key: 'a' }, { key: 'c' }, { key: 'empty-3' }, { key: 'empty-4' }, { key: 'empty-5' }],
    });
    expect(Haptics.impactAsync).toHaveBeenCalledWith('medium');
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    expect(h.onDrop).toHaveBeenCalledWith(['b', 'a', 'c', 'empty-3', 'empty-4', 'empty-5']);
  });

  it('shows a busy state on the photo being replaced and in the slot being filled', () => {
    renderGrid({ busyId: 'b', uploading: true });
    expect(screen.getByLabelText('Photo 2 of 3').props.accessibilityState).toMatchObject({ busy: true });
    expect(screen.getByLabelText('Photo 1 of 3, main photo').props.accessibilityState).toMatchObject({ busy: false });
    const adds = screen.getAllByRole('button', { name: 'Add a photo' });
    expect(adds[0].props.accessibilityState).toMatchObject({ disabled: true });
    expect(adds[1].props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('a new layoutVersion remounts the grid so a declined drop shows the list again', () => {
    const h = handlers();
    const { rerender } = render(
      <ThemeContext.Provider value={createTheme('light', false)}>
        <PhotoGrid photos={three} busyId={null} uploading={false} layoutVersion={0} {...h} />
      </ThemeContext.Provider>,
    );
    const first = screen.getByTestId('sortable-grid');
    rerender(
      <ThemeContext.Provider value={createTheme('light', false)}>
        <PhotoGrid photos={three} busyId={null} uploading={false} layoutVersion={1} {...h} />
      </ThemeContext.Provider>,
    );
    expect(screen.getByTestId('sortable-grid')).not.toBe(first);
  });

  it('speaks Dutch', () => {
    setLocaleForTests('nl');
    renderGrid();
    expect(screen.getByLabelText('Foto 1 van 3, hoofdfoto')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Een foto toevoegen' })).toHaveLength(3);
  });
});
