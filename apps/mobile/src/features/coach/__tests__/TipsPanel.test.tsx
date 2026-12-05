import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import { WritingTips } from '../TipsPanel';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()), impactAsync: jest.fn(() => Promise.resolve()) }));

const ui = (text: string, kind: 'prompt' | 'bio' = 'prompt') => (
  <ThemeProvider scheme="light">
    <WritingTips text={text} kind={kind} />
  </ThemeProvider>
);

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

describe('WritingTips', () => {
  it('shows nothing but the button until asked', () => {
    render(ui('I love travel'));
    expect(screen.getByTestId('get-tips')).toBeTruthy();
    expect(screen.queryByTestId('writing-tips')).toBeNull();
  });

  it('shows at most two tips plus the privacy line when asked', () => {
    render(ui('TRAVEL TRAVEL TRAVEL'));
    fireEvent.press(screen.getByTestId('get-tips'));
    expect(screen.getByTestId('tip-allCaps')).toBeTruthy();
    expect(screen.getByTestId('tip-generic')).toBeTruthy();
    expect(screen.getByText(/never changed or sent/)).toBeTruthy();
  });

  it('says so when there is nothing to suggest, and asks for words first when empty', () => {
    const view = render(ui('i once walked 30 kilometres along the coast for lunch'));
    fireEvent.press(screen.getByTestId('get-tips'));
    expect(screen.getByText('This reads well. Nothing to suggest.')).toBeTruthy();
    view.rerender(ui(''));
    expect(screen.getByTestId('get-tips')).toBeTruthy();
    fireEvent.press(screen.getByTestId('get-tips'));
    expect(screen.getByText('Write a few words first, then ask for tips.')).toBeTruthy();
  });

  it('closes the tips when the text changes, so a tip never describes old words', () => {
    const view = render(ui('I love travel'));
    fireEvent.press(screen.getByTestId('get-tips'));
    expect(screen.getByTestId('writing-tips')).toBeTruthy();
    view.rerender(ui('I love travel a lot'));
    expect(screen.queryByTestId('writing-tips')).toBeNull();
  });

  it('speaks Dutch on a Dutch device', () => {
    setLocaleForTests('nl');
    render(ui('Ik hou van reizen'));
    fireEvent.press(screen.getByTestId('get-tips'));
    expect(screen.getByText(/Veel mensen schrijven dit/)).toBeTruthy();
  });
});
