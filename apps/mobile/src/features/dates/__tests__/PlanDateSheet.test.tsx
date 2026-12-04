import React from 'react';
import { Share } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { DatePlan } from '../../../api/datePlan';
import type { DatePlanner } from '../dateCopy';
import { PlanDateSheet } from '../PlanDateSheet';
import { setLocaleForTests } from '../../../i18n';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

/** 2026-11-29 12:00 Amsterdam: the window is 2026-11-29 .. 2026-12-13. */
const NOW = new Date('2026-11-29T11:00:00.000Z');
const getNow = () => NOW;

const plan = (extra: Partial<DatePlan> = {}): DatePlan => ({
  id: 'p1',
  conversationId: 'c1',
  proposedBy: 'them',
  state: 'PROPOSED',
  date: '2026-12-05',
  time: '19:30',
  startsAt: '2026-12-05T18:30:00.000Z',
  place: 'Cafe Luxembourg',
  note: null,
  cancelReasonKey: null,
  cancelledBy: null,
  createdAt: '2026-11-29T10:00:00.000Z',
  updatedAt: '2026-11-29T10:00:00.000Z',
  ...extra,
});

const planner = (extra: Partial<DatePlanner> = {}): DatePlanner => ({
  availability: { myDates: [], overlap: [] },
  plan: null,
  loading: false,
  busy: false,
  error: null,
  canAnswer: false,
  clearError: jest.fn(),
  refresh: jest.fn(() => Promise.resolve(undefined)),
  setDates: jest.fn(() => Promise.resolve(true)),
  propose: jest.fn(() => Promise.resolve(true)),
  accept: jest.fn(() => Promise.resolve(true)),
  decline: jest.fn(() => Promise.resolve(true)),
  cancel: jest.fn(() => Promise.resolve(true)),
  setCheckIn: jest.fn(() => Promise.resolve(true)),
  removeCheckIn: jest.fn(() => Promise.resolve(true)),
  ...extra,
});

const show = (p: DatePlanner, myUserId = 'me') =>
  render(<PlanDateSheet visible onClose={jest.fn()} planner={p} myUserId={myUserId} otherName="Sam" getNow={getNow} />);

describe('PlanDateSheet: evenings and proposing', () => {
  it('offers the 15 Amsterdam evenings and saves the picked ones with setAvailability', () => {
    const p = planner();
    show(p);
    expect(screen.getByTestId('evening-2026-11-29')).toBeTruthy();
    expect(screen.getByTestId('evening-2026-12-13')).toBeTruthy();
    expect(screen.queryByTestId('evening-2026-12-14')).toBeNull();
    expect(screen.getByTestId('no-overlap')).toBeTruthy();

    const save = screen.getByRole('button', { name: 'Save my evenings' });
    expect(save.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(screen.getByTestId('evening-2026-12-05'));
    fireEvent.press(screen.getByTestId('evening-2026-12-04'));
    fireEvent.press(screen.getByRole('button', { name: 'Save my evenings' }));
    expect(p.setDates).toHaveBeenCalledWith(['2026-12-04', '2026-12-05']);
  });

  it('recounts the evenings each time it opens, so past Amsterdam midnight yesterday is gone', () => {
    const clock = jest.fn(() => NOW);
    const p = planner();
    const ui = (visible: boolean) => (
      <PlanDateSheet visible={visible} onClose={jest.fn()} planner={p} myUserId="me" otherName="Sam" getNow={clock} />
    );
    const { rerender } = render(ui(true));
    expect(screen.getByTestId('evening-2026-11-29')).toBeTruthy();
    rerender(ui(false));
    // 00:30 in Amsterdam on 30 November
    clock.mockReturnValue(new Date('2026-11-29T23:30:00.000Z'));
    rerender(ui(true));
    expect(screen.queryByTestId('evening-2026-11-29')).toBeNull();
    expect(screen.getByTestId('evening-2026-11-30')).toBeTruthy();
    expect(screen.getByTestId('evening-2026-12-14')).toBeTruthy();
  });

  it('lists a saved evening past the window after the window, in calendar order', () => {
    show(planner({ availability: { myDates: ['2026-12-20', '2026-12-14', '2026-11-28'], overlap: [] } }));
    const days = screen.getAllByTestId(/^evening-/).map((el) => String(el.props.testID).slice('evening-'.length));
    expect(days).toHaveLength(17);
    expect(days.slice(0, 2)).toEqual(['2026-11-29', '2026-11-30']);
    expect(days.slice(-3)).toEqual(['2026-12-13', '2026-12-14', '2026-12-20']);
  });

  it('stops at 7 evenings', () => {
    const myDates = ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'];
    show(planner({ availability: { myDates, overlap: [] } }));
    expect(screen.getByTestId('evening-2026-12-06').props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByTestId('evening-2026-12-05').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('proposes a date from the overlap with a time and a place', () => {
    const p = planner({ availability: { myDates: ['2026-12-05', '2026-12-06'], overlap: ['2026-12-05'] } });
    show(p);
    expect(screen.getByRole('button', { name: 'Sat 5 Dec · both free' })).toBeTruthy();
    const suggest = screen.getByRole('button', { name: 'Suggest this date' });
    expect(suggest.props.accessibilityState).toMatchObject({ disabled: true });

    fireEvent.press(screen.getByTestId('overlap-2026-12-05'));
    fireEvent.press(screen.getByRole('button', { name: '19:30' }));
    fireEvent.changeText(screen.getByLabelText('Place'), '  Cafe Luxembourg ');
    fireEvent.press(screen.getByRole('button', { name: 'Suggest this date' }));
    expect(p.propose).toHaveBeenCalledWith({ date: '2026-12-05', time: '19:30', place: 'Cafe Luxembourg' });
  });

  it('shows the "3 times a day" notice for a 429', () => {
    show(planner({ error: 'availability_limit' }));
    expect(screen.getByText(/3 times a day/)).toBeTruthy();
  });

  it('shows the "10 different evenings" notice in English and Dutch for AVAILABILITY_DATE_LIMIT', () => {
    setLocaleForTests('en');
    show(planner({ error: 'availability_date_limit' }));
    expect(
      screen.getByText('You can choose at most 10 different evenings a day. Try again tomorrow.'),
    ).toBeTruthy();
    screen.unmount();
    setLocaleForTests('nl');
    show(planner({ error: 'availability_date_limit' }));
    expect(
      screen.getByText('Je kunt maximaal 10 verschillende avonden per dag kiezen. Probeer het morgen opnieuw.'),
    ).toBeTruthy();
    setLocaleForTests(null);
  });

  it('says when the last plan ended and lets you plan again', () => {
    show(planner({ plan: plan({ state: 'DECLINED' }) }));
    expect(screen.getByText(/did not work out/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save my evenings' })).toBeTruthy();
  });

  it('says when the last plan was cancelled and lets you plan again', () => {
    show(planner({ plan: plan({ state: 'CANCELLED' }) }));
    expect(screen.getByText('The last plan was cancelled. You can suggest another evening.')).toBeTruthy();
    expect(screen.queryByText(/did not work out/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Save my evenings' })).toBeTruthy();
  });

  it('shows only a spinner while the plan loads', () => {
    show(planner({ loading: true, plan: plan() }));
    expect(screen.getByLabelText('Loading the date plan')).toBeTruthy();
    expect(screen.queryByText('Sam suggested a date')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save my evenings' })).toBeNull();
  });

  it('offers the 15 evenings with nothing picked and no overlap before availability is known', () => {
    show(planner({ availability: null }));
    expect(screen.getAllByTestId(/^evening-/)).toHaveLength(15);
    expect(screen.getByTestId('evening-2026-11-29').props.accessibilityState).toMatchObject({ selected: false });
    expect(screen.getByTestId('no-overlap')).toBeTruthy();
  });
});

describe('PlanDateSheet: an open or confirmed plan', () => {
  it('lets the other person accept or decline', () => {
    const p = planner({ plan: plan(), canAnswer: true });
    show(p);
    expect(screen.getByText('Sam suggested a date')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: "Yes, let's meet" }));
    expect(p.accept).toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Not this time' }));
    expect(p.decline).toHaveBeenCalled();
  });

  it('shows no accept/decline to the proposer, who waits and may cancel with a reason', () => {
    const p = planner({ plan: plan({ proposedBy: 'me' }), canAnswer: false });
    show(p);
    expect(screen.getByText('Waiting for Sam')).toBeTruthy();
    expect(screen.queryByRole('button', { name: "Yes, let's meet" })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Not this time' })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Cancel the date' }));
    fireEvent.press(screen.getByRole('button', { name: 'Something came up' }));
    fireEvent.press(screen.getByRole('button', { name: 'Cancel date' }));
    expect(p.cancel).toHaveBeenCalledWith('something_came_up');
  });

  it('confirmed: shares day, time and place only, and sets a check-in with an offset', () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const p = planner({ plan: plan({ state: 'CONFIRMED' }) });
    show(p);
    expect(screen.getByText('It is a date')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Share with a friend' }));
    expect(share).toHaveBeenCalledTimes(1);
    const text = (share.mock.calls[0][0] as { message: string }).message;
    expect(text).toContain('Sat 5 Dec');
    expect(text).toContain('19:30');
    expect(text).toContain('Cafe Luxembourg');
    expect(text).not.toContain('Sam');

    fireEvent.press(screen.getByRole('button', { name: '21:30' }));
    expect(p.setCheckIn).toHaveBeenCalledWith('2026-12-05T20:30:00.000Z');
    const at = (p.setCheckIn as jest.Mock).mock.calls[0][0] as string;
    expect(at).toMatch(/(Z|[+-]\d{2}:\d{2})$/);
    share.mockRestore();
  });

  it('shows a set check-in and removes it', () => {
    const p = planner({
      plan: plan({ state: 'CONFIRMED', checkIn: { at: '2026-12-05T19:30:00.000Z', sent: false } }),
    });
    show(p);
    expect(screen.getByText('We will check in on you at 20:30.')).toBeTruthy();
    expect(screen.getByRole('button', { name: '20:30' }).props.accessibilityState).toMatchObject({ selected: true });
    fireEvent.press(screen.getByRole('button', { name: 'Remove check-in' }));
    expect(p.removeCheckIn).toHaveBeenCalled();
  });
});
