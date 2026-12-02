import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Text, ThemeProvider, useTheme } from '..';

function Probe() {
  const t = useTheme();
  return <Text>{`rt:${t.reduceTransparency}`}</Text>;
}

describe('ThemeProvider on a platform without Reduce Transparency (web)', () => {
  const info = AccessibilityInfo as unknown as Record<string, unknown>;
  const original = info.isReduceTransparencyEnabled;

  afterEach(() => {
    info.isReduceTransparencyEnabled = original;
    jest.restoreAllMocks();
  });

  it('renders and treats the setting as off when the reader is missing', async () => {
    info.isReduceTransparencyEnabled = undefined;
    render(
      <ThemeProvider scheme="light">
        <Probe />
      </ThemeProvider>,
    );
    expect(await screen.findByText('rt:false')).toBeTruthy();
  });

  it('renders when subscribing to the change event throws', async () => {
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(() => {
      throw new Error('unsupported event');
    });
    render(
      <ThemeProvider scheme="light">
        <Probe />
      </ThemeProvider>,
    );
    expect(await screen.findByText('rt:false')).toBeTruthy();
  });
});
