import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

import { setLocaleForTests } from '../../../i18n';
import { YourTurnLimitSheet } from '../YourTurnLimitSheet';

const renderSheet = (count: number, cap: number) => {
  const onClose = jest.fn();
  const onOpenChats = jest.fn();
  render(<YourTurnLimitSheet visible count={count} cap={cap} onClose={onClose} onOpenChats={onOpenChats} />);
  return { onClose, onOpenChats };
};

afterEach(() => setLocaleForTests(null));

describe('YourTurnLimitSheet', () => {
  beforeEach(() => setLocaleForTests('en'));

  it('shows the English copy with the count and cap, and wires both buttons', () => {
    const { onClose, onOpenChats } = renderSheet(3, 3);
    expect(screen.getByText('People are waiting for you')).toBeTruthy();
    expect(screen.getByText('3 of 3 chats are waiting for your reply')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Go to chats' }));
    expect(onOpenChats).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses the singular form for one chat', () => {
    renderSheet(1, 3);
    expect(screen.getByText('1 of 3 chats is waiting for your reply')).toBeTruthy();
  });

  it('shows Dutch copy on a Dutch device', () => {
    setLocaleForTests('nl');
    renderSheet(3, 3);
    expect(screen.getByText('Er wachten mensen op je')).toBeTruthy();
    expect(screen.getByText('3 van de 3 chats wachten op je antwoord')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Naar chats' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Niet nu' })).toBeTruthy();
    expect(screen.queryByText('Go to chats')).toBeNull();
  });
});
