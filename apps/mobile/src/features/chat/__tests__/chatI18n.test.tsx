import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { setLocaleForTests } from '../../../i18n';
import { CloseKindlySheet } from '../CloseKindlySheet';
import { ConversationRow } from '../ConversationRow';
import { NewMatchesRow } from '../NewMatchesRow';
import { OpeningContextCard } from '../OpeningContextCard';
import { ReadyToMeetCard } from '../ReadyToMeetCard';
import { SystemMessage } from '../SystemMessage';
import { ThreadHeader } from '../ThreadHeader';
import { YourTurnHeader } from '../YourTurnHeader';
import { systemMessageCopy } from '../systemCopy';
import { formatListTime } from '../sectionConversations';
import { buildStarters } from '../threadLogic';
import { conversation, message, talking } from './fixtures';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: View };
});

describe('T-110 chat copy follows the app language', () => {
  beforeEach(() => setLocaleForTests('nl'));
  afterEach(() => setLocaleForTests(null));

  it('system messages: date titles, cancel reason and the kind goodbye', () => {
    const cancelled = message({ id: 's1', systemKey: 'date_cancelled', systemReason: 'not_feeling_it', content: 'English fallback' });
    expect(systemMessageCopy(cancelled, false, 'Sam')).toEqual({
      title: 'Sam heeft de date geannuleerd',
      body: 'Ik heb er geen goed gevoel bij',
    });
    expect(systemMessageCopy(message({ systemKey: 'date_confirmed' }), true, 'Sam')?.title).toBe('Je zei ja. Het is een date!');
    const closed = systemMessageCopy(message({ systemKey: 'met_someone' }), false, 'Sam');
    expect(closed?.title).toBe('Sam heeft deze chat vriendelijk afgesloten');
    expect(closed?.body).toBe('Bedankt voor het praten. Ik heb iemand ontmoet, en ik wens je het allerbeste.');
  });

  it('SystemMessage renders the Dutch title and body', () => {
    render(<SystemMessage message={message({ id: 's2', systemKey: 'date_proposed', content: 'English fallback' })} mine={false} otherName="Sam" />);
    expect(screen.getByText('Sam heeft een date voorgesteld')).toBeTruthy();
    expect(screen.queryByText('English fallback')).toBeNull();
  });

  it('CloseKindlySheet: Dutch options, preview and a11y', () => {
    const onConfirm = jest.fn();
    render(<CloseKindlySheet visible name="Sam" onClose={jest.fn()} onConfirm={onConfirm} />);
    fireEvent.press(screen.getByRole('button', { name: 'Nu niet klaar ervoor' }));
    expect(screen.getByText(/Ik ben hier nu niet aan toe/)).toBeTruthy();
    expect(screen.getByText('Dit leest Sam')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Sluit de chat met Sam vriendelijk af' }));
    expect(onConfirm).toHaveBeenCalledWith('not_ready');
    expect(screen.getByRole('button', { name: 'Blijf chatten' })).toBeTruthy();
  });

  it('ConversationRow: Dutch status, unread and preview in the label', () => {
    const c = talking('a', '2026-11-01T09:00:00.000Z', { yourTurn: true, unreadCount: 2 });
    render(<ConversationRow conversation={c} me="me" section="yourTurn" quiet={false} onOpen={jest.fn()} onCloseKindly={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Person a. Jouw beurt. 2 ongelezen. Hi from a' })).toBeTruthy();
    expect(screen.getByText('Hi from a')).toBeTruthy();
  });

  it('ConversationRow: empty preview and closed badge', () => {
    render(<ConversationRow conversation={conversation('b', { closed: true })} me="me" section="closed" quiet={false} onOpen={jest.fn()} onCloseKindly={jest.fn()} />);
    expect(screen.getByText('Nog geen berichten')).toBeTruthy();
    expect(screen.getByText('Gesloten')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Gesloten, alleen lezen/ })).toBeTruthy();
  });

  it('NewMatchesRow and YourTurnHeader', () => {
    render(<NewMatchesRow conversations={[conversation('n')]} me="me" onOpen={jest.fn()} />);
    expect(screen.getByText('Nieuwe matches · 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Nieuwe match: Person n. Zeg hallo' })).toBeTruthy();
    render(<YourTurnHeader count={6} cap={6} />);
    expect(screen.getByText('Jouw beurt · 6 van 6')).toBeTruthy();
    expect(screen.getByText(/^6 mensen wachten op je\./)).toBeTruthy();
  });

  it('OpeningContextCard and ReadyToMeetCard', () => {
    render(<OpeningContextCard context={{ fromUserId: 'them', note: 'Leuk', target: { type: 'prompt', id: 'p' } }} me="me" otherName="Sam" />);
    expect(screen.getByText('Sam vond jouw antwoord leuk')).toBeTruthy();
    expect(screen.getByText('Berichtje van Sam')).toBeTruthy();
    render(<ReadyToMeetCard plan={null} otherName="Sam" onOpen={jest.fn()} />);
    expect(screen.getByText('Klaar om af te spreken?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Plan een date' })).toBeTruthy();
  });

  it('ThreadHeader: Dutch actions and menu', () => {
    render(
      <ThreadHeader
        topInset={0}
        name="Sam"
        canOpenProfile
        isTyping
        yourTurn
        menuOpen
        canPlanDate
        canCloseKindly
        onBack={jest.fn()}
        onOpenProfile={jest.fn()}
        onPlanDate={jest.fn()}
        onToggleMenu={jest.fn()}
        onSafetyAction={jest.fn()}
        onCloseKindly={jest.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Terug' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bekijk het profiel van Sam' })).toBeTruthy();
    expect(screen.getByText('aan het typen...')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Vriendelijk afsluiten' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Melden' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Blokkeren' })).toBeTruthy();
  });

  it('list time and starters', () => {
    const now = new Date(2026, 10, 29, 12, 0);
    expect(formatListTime(new Date(2026, 10, 28, 9, 5).toISOString(), now)).toBe('Gisteren');
    expect(formatListTime(new Date(2026, 9, 5, 9, 5).toISOString(), now)).toBe('5 okt');
    expect(buildStarters({ fromUserId: 'me', note: '', target: { type: 'photo', id: 'x' } }, 'me')).toEqual(['Die foto viel me op. Waar is hij genomen?']);
  });
});
