import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { CloseKindlySheet } from '../CloseKindlySheet';
import { OpeningContextCard } from '../OpeningContextCard';
import { ReadyToMeetCard } from '../ReadyToMeetCard';
import { SystemMessage } from '../SystemMessage';
import { YourTurnHeader } from '../YourTurnHeader';
import { ME, THEM, message } from './fixtures';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

describe('SystemMessage', () => {
  it('renders the keyed copy, not the raw content', () => {
    render(
      <SystemMessage
        message={message({ id: 's1', systemKey: 'date_cancelled', systemReason: 'reschedule', content: 'I have to cancel our date.' })}
        mine={false}
        otherName="Sam"
      />
    );
    expect(screen.getByText('Sam cancelled the date')).toBeTruthy();
    expect(screen.getByText('Can we pick another day?')).toBeTruthy();
    expect(screen.queryByText('I have to cancel our date.')).toBeNull();
  });
});

describe('CloseKindlySheet', () => {
  it('offers the 3 goodbyes, previews the text and confirms the chosen key', () => {
    const onConfirm = jest.fn();
    render(<CloseKindlySheet visible name="Sam" onClose={jest.fn()} onConfirm={onConfirm} />);
    expect(screen.getByRole('button', { name: 'Thanks, but not a match' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Not ready right now' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'I met someone' }));
    expect(screen.getByText(/I have met someone/)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Close the chat with Sam kindly' }));
    expect(onConfirm).toHaveBeenCalledWith('met_someone');
  });

  it('shows an error and closes through "Keep chatting"', () => {
    const onClose = jest.fn();
    render(<CloseKindlySheet visible name="Sam" error="Could not close" onClose={onClose} onConfirm={jest.fn()} />);
    expect(screen.getByText('Could not close')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Keep chatting' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('YourTurnHeader', () => {
  it('shows "Your turn · n of 6" and a notice at the cap', () => {
    const { rerender } = render(<YourTurnHeader count={2} cap={6} />);
    expect(screen.getByText('Your turn · 2 of 6')).toBeTruthy();
    expect(screen.queryByText(/6 people are waiting/)).toBeNull();
    rerender(<YourTurnHeader count={6} cap={6} />);
    expect(screen.getByText(/6 people are waiting for you/)).toBeTruthy();
  });
});

describe('OpeningContextCard', () => {
  it('shows what started the match and the note', () => {
    render(
      <OpeningContextCard context={{ fromUserId: THEM, note: 'Your hiking answer!', target: { type: 'prompt', id: 'p1' } }} me={ME} otherName="Sam" />
    );
    expect(screen.getByText('Sam liked your answer')).toBeTruthy();
    expect(screen.getByText('“Your hiking answer!”')).toBeTruthy();
  });
});

describe('ReadyToMeetCard', () => {
  it('invites to plan, or shows the plan going on', () => {
    const onOpen = jest.fn();
    const { rerender } = render(<ReadyToMeetCard plan={null} otherName="Sam" onOpen={onOpen} />);
    expect(screen.getByText('Ready to meet?')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Plan a date' }));
    expect(onOpen).toHaveBeenCalled();
    rerender(
      <ReadyToMeetCard
        plan={{ id: 'p', state: 'CONFIRMED', date: '2026-12-05', time: '19:30', place: 'Cafe' } as never}
        otherName="Sam"
        onOpen={onOpen}
      />
    );
    expect(screen.getByText('It is a date')).toBeTruthy();
    expect(screen.getByText('Sat 5 Dec · 19:30 · Cafe')).toBeTruthy();
  });
});
