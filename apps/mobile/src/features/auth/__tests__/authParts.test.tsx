import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Feather: () => <Text>icon</Text> };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { AuthLink, AuthSwitchPrompt } from '../AuthLink';
import { AuthScaffold } from '../AuthScaffold';
import { FormError } from '../FormError';
import { TextField } from '../TextField';
import { ThemeContext } from '../../../design/ThemeContext';
import { createTheme } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

jest.setTimeout(20000);

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

describe('TextField', () => {
  it('labels the input and shows the error text', () => {
    render(<TextField label="Email" error="Email is required" value="" onChangeText={jest.fn()} />);
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByText('Email is required')).toBeTruthy();
  });

  it('forwards typing and focus events', () => {
    const onChangeText = jest.fn();
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    render(<TextField label="Password" value="" onChangeText={onChangeText} onFocus={onFocus} onBlur={onBlur} />);
    const input = screen.getByLabelText('Password');
    fireEvent(input, 'focus');
    fireEvent.changeText(input, 'abc');
    fireEvent(input, 'blur');
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onChangeText).toHaveBeenCalledWith('abc');
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it.each(['light', 'dark'] as const)('takes its colours from the %s theme', (scheme) => {
    const theme = createTheme(scheme, false);
    render(
      <ThemeContext.Provider value={theme}>
        <TextField label="Email" error="bad" value="" onChangeText={jest.fn()} />
      </ThemeContext.Provider>,
    );
    expect(screen.getByLabelText('Email').props.style).toMatchObject({
      borderColor: theme.colors.danger,
      backgroundColor: theme.colors.surface,
      color: theme.colors.text,
    });
  });
});

describe('FormError', () => {
  it('is an alert that shows the message as given', () => {
    render(<FormError message="Too many attempts" />);
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('Too many attempts')).toBeTruthy();
  });

  it.each(['light', 'dark'] as const)('uses the danger-soft background in %s', (scheme) => {
    const theme = createTheme(scheme, false);
    render(
      <ThemeContext.Provider value={theme}>
        <FormError message="Bad" />
      </ThemeContext.Provider>,
    );
    expect(StyleSheet.flatten(screen.getByRole('alert').props.style).backgroundColor).toBe(theme.colors.dangerSoft);
  });
});

describe('AuthLink and AuthSwitchPrompt', () => {
  it('presses as a link with the label', () => {
    const onPress = jest.fn();
    render(<AuthSwitchPrompt prompt="Already?" action="Sign in" onPress={onPress} />);
    fireEvent.press(screen.getByLabelText('Sign in'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Already?')).toBeTruthy();
  });

  it('keeps a 44pt touch target', () => {
    render(<AuthLink label="Forgot password?" onPress={jest.fn()} align="end" />);
    expect(StyleSheet.flatten(screen.getByLabelText('Forgot password?').props.style)).toMatchObject({
      minHeight: 44,
      minWidth: 44,
    });
  });
});

describe('AuthScaffold', () => {
  it('renders children and shows a labelled back button only with onBack', () => {
    const onBack = jest.fn();
    const { rerender } = render(
      <AuthScaffold>
        <FormError message="Child" />
      </AuthScaffold>,
    );
    expect(screen.getByText('Child')).toBeTruthy();
    expect(screen.queryByLabelText('Back')).toBeNull();

    rerender(
      <AuthScaffold onBack={onBack}>
        <FormError message="Child" />
      </AuthScaffold>,
    );
    fireEvent.press(screen.getByLabelText('Back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('labels the back button in Dutch', () => {
    setLocaleForTests('nl');
    render(<AuthScaffold onBack={jest.fn()}>{null}</AuthScaffold>);
    expect(screen.getByLabelText('Terug')).toBeTruthy();
  });
});
