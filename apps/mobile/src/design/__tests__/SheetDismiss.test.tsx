import React from 'react';
import { Platform } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Sheet, Text, ThemeProvider } from '..';

const renderSheet = (visible: boolean, onDismiss: () => void) => (
  <ThemeProvider scheme="light">
    <Sheet visible={visible} onClose={jest.fn()} title="Pick" onDismiss={onDismiss}>
      <Text>body</Text>
    </Sheet>
  </ThemeProvider>
);

describe('Sheet onDismiss', () => {
  const original = Platform.OS;
  afterEach(() => {
    Platform.OS = original;
  });

  it('on Android runs right after the sheet closes, not on open or re-render', () => {
    Platform.OS = 'android';
    const onDismiss = jest.fn();
    const { rerender } = render(renderSheet(true, onDismiss));
    expect(screen.getByText('body')).toBeTruthy();
    rerender(renderSheet(true, onDismiss));
    expect(onDismiss).not.toHaveBeenCalled();
    rerender(renderSheet(false, onDismiss));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    rerender(renderSheet(false, onDismiss));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('on iOS it is the Modal onDismiss, never run by the effect', () => {
    Platform.OS = 'ios';
    const onDismiss = jest.fn();
    const { rerender } = render(renderSheet(true, onDismiss));
    rerender(renderSheet(false, onDismiss));
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
