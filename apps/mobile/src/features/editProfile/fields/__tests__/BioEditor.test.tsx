import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, colorSchemes } from '../../../../design';
import { setLocaleForTests } from '../../../../i18n';
import { BioEditor } from '../BioEditor';
import { NameSheet } from '../NameSheet';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const wrap = (node: React.ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">{node}</ThemeProvider>
    </SafeAreaProvider>,
  );

let alert: jest.SpyInstance;
beforeEach(() => {
  setLocaleForTests('en');
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => {
  alert.mockRestore();
  setLocaleForTests(null);
});

const colorOf = (node: { props: { style?: unknown } }) =>
  (StyleSheet.flatten(node.props.style as never) as { color?: string }).color;

describe('BioEditor', () => {
  const setup = (over: Partial<React.ComponentProps<typeof BioEditor>> = {}) => {
    const props = {
      visible: true,
      initial: 'Hello',
      onSave: jest.fn().mockResolvedValue(undefined),
      onSaved: jest.fn(),
      onClose: jest.fn(),
      ...over,
    };
    wrap(<BioEditor {...props} />);
    return props;
  };

  it('shows the hint, the saved text and a counter; Save waits for a change', () => {
    setup();
    expect(screen.getByText('What would a good first date with you look like?')).toBeTruthy();
    expect(screen.getByLabelText('Bio').props.value).toBe('Hello');
    expect(screen.getByText('5/500')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('warns near the limit by turning the counter into a danger colour', () => {
    setup({ initial: 'x'.repeat(449) });
    expect(colorOf(screen.getByText('449/500'))).toBe(colorSchemes.light.textMuted);
    fireEvent.changeText(screen.getByLabelText('Bio'), 'x'.repeat(451));
    expect(colorOf(screen.getByText('451/500'))).toBe(colorSchemes.light.danger);
  });

  it('saves only the bio, trimmed, then reports success', async () => {
    const props = setup();
    fireEvent.changeText(screen.getByLabelText('Bio'), '  Hi there ');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    expect(props.onSave).toHaveBeenCalledWith('Hi there');
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it('a failed save keeps the text, shows the message and turns the button into Try again', async () => {
    const props = setup({ onSave: jest.fn().mockRejectedValue(new Error('offline')) });
    fireEvent.changeText(screen.getByLabelText('Bio'), 'Changed');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    expect(screen.getByLabelText('Bio').props.value).toBe('Changed');
    expect(screen.getByText('Could not save that. Please try again.')).toBeTruthy();
    expect(props.onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('closes straight away when nothing changed, and asks before throwing a change away', () => {
    const props = setup();
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);

    fireEvent.changeText(screen.getByLabelText('Bio'), 'Changed');
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(
      'Discard changes?',
      expect.any(String),
      expect.arrayContaining([expect.objectContaining({ text: 'Keep editing', isPreferred: true })]),
      expect.anything(),
    );
  });
});

describe('NameSheet', () => {
  it('validates, saves the trimmed name and offers Try again after a failure', async () => {
    const onSave = jest.fn().mockRejectedValueOnce({ response: { data: { message: 'Name taken' } } }).mockResolvedValue(undefined);
    const onSaved = jest.fn();
    wrap(<NameSheet visible initial="Sam" onSave={onSave} onSaved={onSaved} onClose={jest.fn()} />);

    fireEvent.changeText(screen.getByLabelText('Display name'), 'S');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    expect(screen.getByText('Display name must be at least 2 characters')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByLabelText('Display name'), ' Sammy ');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    expect(onSave).toHaveBeenCalledWith('Sammy');
    expect(screen.getByText('Name taken')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });
});
