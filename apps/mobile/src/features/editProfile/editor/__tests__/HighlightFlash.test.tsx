import React from 'react';
import { Animated } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { createTheme, ThemeProvider } from '../../../../design';
import { ThemeContext } from '../../../../design/ThemeContext';
import { HighlightFlash } from '../HighlightFlash';

afterEach(() => jest.restoreAllMocks());

const flat = (style: unknown): { opacity?: number } =>
  Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity)) : (style as object);

describe('HighlightFlash', () => {
  it('fades out over about a second when motion is allowed', () => {
    const timing = jest.spyOn(Animated, 'timing');
    render(
      <ThemeProvider scheme="light">
        <HighlightFlash active />
      </ThemeProvider>,
    );
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 0, duration: 1200 }));
  });

  it('is static with Reduce Motion: shown, never animated', () => {
    const timing = jest.spyOn(Animated, 'timing');
    render(
      <ThemeContext.Provider value={createTheme('light', true)}>
        <HighlightFlash active />
      </ThemeContext.Provider>,
    );
    expect(timing).not.toHaveBeenCalled();
    expect(flat(screen.getByTestId('highlight-flash', { includeHiddenElements: true }).props.style).opacity).toBe(1);
  });

  it('is invisible, hidden from screen readers and takes no touches when not active', () => {
    render(
      <ThemeProvider scheme="light">
        <HighlightFlash active={false} />
      </ThemeProvider>,
    );
    const node = screen.getByTestId('highlight-flash', { includeHiddenElements: true });
    expect(flat(node.props.style).opacity).toBe(0);
    expect(node.props.pointerEvents).toBe('none');
    expect(node.props.accessibilityElementsHidden).toBe(true);
  });
});
