import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SettingRow } from '../SettingRow';

describe('SettingRow accessibility', () => {
  it('toggle row is the switch: exposes checked state and toggles on press', () => {
    const onValueChange = jest.fn();
    render(<SettingRow label="Push notifications" icon="close" value={false} onValueChange={onValueChange} />);

    const row = screen.getByRole('switch', { name: 'Push notifications' });
    expect(row.props.accessibilityState).toEqual({ checked: false, disabled: false });

    fireEvent.press(row);
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it('reports checked=true and toggles off', () => {
    const onValueChange = jest.fn();
    render(<SettingRow label="Likes" icon="close" value onValueChange={onValueChange} />);
    const row = screen.getByRole('switch', { name: 'Likes' });
    expect(row.props.accessibilityState.checked).toBe(true);
    fireEvent.press(row);
    expect(onValueChange).toHaveBeenCalledWith(false);
  });

  it('does not toggle when the switch is disabled', () => {
    const onValueChange = jest.fn();
    render(<SettingRow label="Likes" icon="close" value onValueChange={onValueChange} switchDisabled />);
    fireEvent.press(screen.getByRole('switch', { name: 'Likes' }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('plain row keeps button semantics and calls onPress', () => {
    const onPress = jest.fn();
    render(<SettingRow label="Blocked users" icon="close" onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Blocked users' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
