import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { DatePlan } from '../../../api/datePlan';
import { setLocaleForTests } from '../../../i18n';
import { DatePlanCard } from '../DatePlanCard';
import { DateSafety } from '../DateSafety';
import { EveningPicker } from '../EveningPicker';
import { formatDay, shareText } from '../dateUtils';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

const plan = (extra: Partial<DatePlan> = {}): DatePlan => ({
  id: 'p1',
  conversationId: 'c1',
  proposedBy: 'me',
  state: 'PROPOSED',
  date: '2026-12-05',
  time: '19:30',
  startsAt: '2026-12-05T18:30:00.000Z',
  place: 'Cafe Sol',
  note: null,
  cancelReasonKey: null,
  cancelledBy: null,
  createdAt: '2026-11-29T10:00:00.000Z',
  updatedAt: '2026-11-29T10:00:00.000Z',
  ...extra,
});

const card = (p: DatePlan, extra: Partial<React.ComponentProps<typeof DatePlanCard>> = {}) =>
  render(
    <DatePlanCard plan={p} canAnswer={false} mine otherName="Sam" busy={false} onAccept={jest.fn()} onDecline={jest.fn()} onCancel={jest.fn()} {...extra} />,
  );

describe('T-110 date planner copy follows the app language', () => {
  beforeEach(() => setLocaleForTests('nl'));
  afterEach(() => setLocaleForTests(null));

  it('DatePlanCard waiting: Dutch headline, day and cancel flow with reasons', () => {
    card(plan());
    expect(screen.getByText('Wachten op Sam')).toBeTruthy();
    expect(screen.getByText('za 5 dec · 19:30')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Annuleer de date' }));
    expect(screen.getByText('Vertel Sam waarom (optioneel)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ik heb er geen goed gevoel bij' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Date annuleren' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Laat maar staan' })).toBeTruthy();
  });

  it('DatePlanCard from the other person: Dutch headline and answer buttons', () => {
    card(plan({ proposedBy: 'them' }), { mine: false, canAnswer: true });
    expect(screen.getByText('Sam heeft een date voorgesteld')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ja, laten we afspreken' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Deze keer niet' })).toBeTruthy();
  });

  it('DatePlanCard confirmed: Dutch headline', () => {
    card(plan({ state: 'CONFIRMED' }));
    expect(screen.getByText('Het is een date')).toBeTruthy();
  });

  it('DateSafety: Dutch title, hint, check-in text and share message', () => {
    render(
      <DateSafety
        plan={plan({ state: 'CONFIRMED', checkIn: { at: '2026-12-05T19:30:00.000Z', sent: false } })}
        busy={false}
        onSetCheckIn={jest.fn()}
        onRemoveCheckIn={jest.fn()}
      />,
    );
    expect(screen.getByText('Blijf veilig')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Deel met een vriend(in)' })).toBeTruthy();
    expect(screen.getByText('We checken om 20:30 bij je in.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check-in verwijderen' })).toBeTruthy();
    expect(shareText(plan())).toBe('Ik heb een date op za 5 dec om 19:30, bij Cafe Sol. Ik laat het je weten als ik thuis ben.');
  });

  it('EveningPicker: Dutch title, hint and shared marker', () => {
    render(<EveningPicker days={['2026-12-05']} selected={[]} overlap={['2026-12-05']} dirty={false} busy={false} onToggle={jest.fn()} onSave={jest.fn()} />);
    expect(screen.getByText('Wanneer ben je vrij?')).toBeTruthy();
    expect(screen.getByText(/^Kies maximaal 7 avonden/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'za 5 dec · allebei vrij' })).toBeTruthy();
    expect(formatDay('2026-12-05')).toBe('za 5 dec');
  });
});
