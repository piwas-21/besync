import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { COACH_DEBOUNCE_MS, PromptCoachHint } from '../PromptCoachHint';
import { setLocaleForTests } from '../../../i18n';

const GENERIC_EN = 'Lots of people say this. What is a specific moment or detail only you would mention?';
const EMPTY_EN = 'Add an answer so people can get to know you.';

describe('PromptCoachHint', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    setLocaleForTests('en');
  });
  afterEach(() => {
    jest.useRealTimers();
    setLocaleForTests(null);
  });

  it('shows the generic tip for "I love travel"', () => {
    render(<PromptCoachHint answer="I love travel" />);
    expect(screen.getByText(GENERIC_EN)).toBeTruthy();
  });

  it('shows the empty tip for an empty answer', () => {
    render(<PromptCoachHint answer="" />);
    expect(screen.getByText(EMPTY_EN)).toBeTruthy();
  });

  it('shows Dutch text on a Dutch device', () => {
    setLocaleForTests('nl');
    render(<PromptCoachHint answer="I love travel" />);
    expect(screen.getByText('Veel mensen zeggen dit. Welk specifiek moment of detail past alleen bij jou?')).toBeTruthy();
  });

  it('is a polite live region with a "Tip:" label', () => {
    render(<PromptCoachHint answer="" />);
    const hint = screen.getByTestId('prompt-coach-hint');
    expect(hint.props.accessibilityLiveRegion).toBe('polite');
    expect(hint.props.accessibilityLabel).toBe(`Tip: ${EMPTY_EN}`);
  });

  it('waits 400 ms after the last keystroke before changing the tip', () => {
    const view = render(<PromptCoachHint answer="" />);
    view.rerender(<PromptCoachHint answer="I love travel" />);
    act(() => jest.advanceTimersByTime(COACH_DEBOUNCE_MS - 1));
    expect(screen.getByText(EMPTY_EN)).toBeTruthy();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByText(GENERIC_EN)).toBeTruthy();
    expect(COACH_DEBOUNCE_MS).toBe(400);
  });

  it('never repeats or rewrites the answer', () => {
    render(<PromptCoachHint answer="I love travel" />);
    expect(screen.queryByText(/I love travel/)).toBeNull();
  });
});
