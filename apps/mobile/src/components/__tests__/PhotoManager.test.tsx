import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { PhotoManager } from '../PhotoManager';
import { ThemeContext } from '../../design/ThemeContext';
import { createTheme } from '../../design';
import { setLocaleForTests } from '../../i18n';

jest.setTimeout(20000);

type Manager = React.ComponentProps<typeof PhotoManager>['manager'];

const photo = (id: string, order: number, isPrimary = false) => ({
  id,
  url: `https://cdn/${id}.jpg`,
  order,
  isPrimary,
});

function makeManager(over: Partial<Manager> = {}): Manager {
  return {
    photos: [photo('a', 0, true), photo('b', 1), photo('c', 2)],
    isLoading: false,
    isBusy: false,
    error: null,
    canAddMore: true,
    pick: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn().mockResolvedValue(undefined),
    makePrimary: jest.fn().mockResolvedValue(undefined),
    move: jest.fn().mockResolvedValue(undefined),
    refresh: jest.fn().mockResolvedValue(undefined),
    ...over,
  } as unknown as Manager;
}

beforeEach(() => {
  setLocaleForTests('en');
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => {
  setLocaleForTests(null);
  jest.restoreAllMocks();
});

describe('PhotoManager', () => {
  it.each(['light', 'dark'] as const)('renders the grid in the %s theme', (scheme) => {
    render(
      <ThemeContext.Provider value={createTheme(scheme, false)}>
        <PhotoManager manager={makeManager()} />
      </ThemeContext.Provider>,
    );
    expect(screen.getByLabelText('Profile photo 1')).toBeTruthy();
    expect(screen.getByText('Main')).toBeTruthy();
    expect(screen.getByText('3/6 photos')).toBeTruthy();
    expect(screen.getByLabelText('Add a photo')).toBeTruthy();
  });

  it('moves, makes main and confirms a delete with the same calls as before', () => {
    const manager = makeManager();
    render(<PhotoManager manager={manager} />);
    fireEvent.press(screen.getByLabelText('Move photo 2 right'));
    expect(manager.move).toHaveBeenCalledWith(1, 1);
    fireEvent.press(screen.getByLabelText('Move photo 2 left'));
    expect(manager.move).toHaveBeenCalledWith(1, -1);
    fireEvent.press(screen.getByLabelText('Make photo 2 the main photo'));
    expect(manager.makePrimary).toHaveBeenCalledWith('b');
    expect(screen.queryByLabelText('Make photo 1 the main photo')).toBeNull();

    fireEvent.press(screen.getByLabelText('Delete photo 3 of 3'));
    const [title, , buttons] = (Alert.alert as jest.Mock).mock.calls[0];
    expect(title).toBe('Delete photo');
    buttons.find((b: { style?: string }) => b.style === 'destructive').onPress();
    expect(manager.remove).toHaveBeenCalledWith('c');
  });

  it('offers camera and library, and hides Add at the limit', () => {
    const manager = makeManager();
    const { unmount } = render(<PhotoManager manager={manager} />);
    fireEvent.press(screen.getByLabelText('Add a photo'));
    const buttons = (Alert.alert as jest.Mock).mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual(['Take photo', 'Choose from library', 'Cancel']);
    buttons[0].onPress?.();
    buttons[1].onPress?.();
    expect(manager.pick).toHaveBeenNthCalledWith(1, 'camera');
    expect(manager.pick).toHaveBeenNthCalledWith(2, 'library');
    unmount();
    render(<PhotoManager manager={makeManager({ canAddMore: false })} />);
    expect(screen.queryByLabelText('Add a photo')).toBeNull();
  });

  it('disables controls while busy and shows the error as an alert', () => {
    render(<PhotoManager manager={makeManager({ isBusy: true, error: 'Upload failed' })} />);
    expect(screen.getByLabelText('Delete photo 1 of 3').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('gives every photo control a touch area of at least 44 x 44', () => {
    render(<PhotoManager manager={makeManager()} />);
    const labels = [
      'Delete photo 2 of 3',
      'Move photo 2 left',
      'Move photo 2 right',
      'Make photo 2 the main photo',
    ];
    for (const label of labels) {
      const props = screen.getByLabelText(label).props;
      const style = StyleSheet.flatten(props.style) as { width: number; height: number };
      // The cell clips overflow, so the 44pt must be the control itself, not hitSlop.
      expect(props.hitSlop).toBeUndefined();
      expect(style.width).toBeGreaterThanOrEqual(44);
      expect(style.height).toBeGreaterThanOrEqual(44);
    }
  });

  it('never lets two targets in a row overlap on a narrow (320pt phone) cell, keeps 44pt from 88pt', () => {
    render(<PhotoManager manager={makeManager()} />);
    const widthOf = (label: string) =>
      (StyleSheet.flatten(screen.getByLabelText(label).props.style) as { width: number }).width;
    const layout = (width: number) =>
      act(() => {
        fireEvent(screen.getByTestId('photo-cell-1'), 'layout', {
          nativeEvent: { layout: { width, height: width * (4 / 3), x: 0, y: 0 } },
        });
      });
    layout(84);
    expect(widthOf('Move photo 2 left') + widthOf('Move photo 2 right')).toBeLessThanOrEqual(84);
    expect(widthOf('Make photo 2 the main photo') + widthOf('Delete photo 2 of 3')).toBeLessThanOrEqual(84);
    layout(100);
    expect(widthOf('Move photo 2 left')).toBe(44);
    expect(widthOf('Delete photo 2 of 3')).toBe(44);
  });

  it('puts make-main on the top row so the bottom row holds only the two chevrons', () => {
    render(<PhotoManager manager={makeManager()} />);
    expect(screen.getAllByLabelText(/^Move photo 1 /)).toHaveLength(2);
    expect(screen.queryByLabelText('Make photo 1 the main photo')).toBeNull();
  });

  it('reads Dutch in NL', () => {
    setLocaleForTests('nl');
    render(<PhotoManager manager={makeManager()} />);
    expect(screen.getByLabelText('Profielfoto 1')).toBeTruthy();
    expect(screen.getByText('Hoofdfoto')).toBeTruthy();
    expect(screen.getByText('3/6 foto’s')).toBeTruthy();
    expect(screen.getByLabelText('Foto 3 van 3 verwijderen')).toBeTruthy();
  });
});
