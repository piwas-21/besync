import { systemMessageCopy } from '../systemCopy';
import {
  buildStarters,
  hasWritten,
  isActivePlan,
  isMyTurn,
  isReadyToMeet,
  openingCopy,
} from '../threadLogic';
import { ME, THEM, message } from './fixtures';

describe('systemMessageCopy', () => {
  it('turns a close key into kind copy from either side, not the raw content', () => {
    const goodbye = message({ systemKey: 'not_ready', content: 'RAW FALLBACK', senderId: THEM });
    const theirs = systemMessageCopy(goodbye, false, 'Sam');
    expect(theirs?.title).toBe('Sam closed this chat kindly');
    expect(theirs?.body).toMatch(/not ready for this right now/);
    expect(JSON.stringify(theirs)).not.toContain('RAW FALLBACK');
    expect(systemMessageCopy(goodbye, true, 'Sam')?.title).toBe('You closed this chat kindly');
  });

  it('covers every date key and adds the cancel reason', () => {
    expect(systemMessageCopy(message({ systemKey: 'date_proposed' }), false, 'Sam')?.title).toBe('Sam suggested a date');
    expect(systemMessageCopy(message({ systemKey: 'date_confirmed' }), true, 'Sam')?.title).toBe('You said yes. It is a date!');
    expect(systemMessageCopy(message({ systemKey: 'date_declined' }), false, 'Sam')?.title).toBe('Sam cannot make this date');
    expect(
      systemMessageCopy(message({ systemKey: 'date_cancelled', systemReason: 'something_came_up' }), false, 'Sam')
    ).toEqual({ title: 'Sam cancelled the date', body: 'Something came up' });
  });

  it('is null for a normal message and falls back to content for an unknown key', () => {
    expect(systemMessageCopy(message(), false, 'Sam')).toBeNull();
    expect(systemMessageCopy(message({ systemKey: 'future_key', content: 'Fallback' }), false, 'Sam')).toEqual({ title: 'Fallback' });
  });
});

describe('turns and readiness', () => {
  const mine = (id: string) => message({ id, senderId: ME });
  const theirs = (id: string) => message({ id, senderId: THEM });

  it('is my turn when they wrote last (system messages ignored)', () => {
    expect(isMyTurn([theirs('2'), mine('1')], ME)).toBe(true);
    expect(isMyTurn([message({ id: 's', systemKey: 'date_proposed', senderId: ME }), theirs('1')], ME)).toBe(true);
    expect(isMyTurn([mine('2'), theirs('1')], ME)).toBe(false);
    expect(isMyTurn([], ME)).toBe(false);
  });

  it('knows whether I wrote here', () => {
    expect(hasWritten([theirs('1')], ME)).toBe(false);
    expect(hasWritten([theirs('2'), mine('1')], ME)).toBe(true);
    expect(hasWritten([mine('1')], undefined)).toBe(false);
  });

  it('is ready to meet after 3 messages each', () => {
    const few = [mine('1'), theirs('2'), mine('3'), theirs('4'), mine('5')];
    expect(isReadyToMeet(few, ME)).toBe(false);
    expect(isReadyToMeet([...few, theirs('6')], ME)).toBe(true);
  });

  it('treats only proposed and confirmed plans as active', () => {
    const base = { id: 'p' } as never;
    expect(isActivePlan(null)).toBe(false);
    expect(isActivePlan({ ...(base as object), state: 'PROPOSED' } as never)).toBe(true);
    expect(isActivePlan({ ...(base as object), state: 'CONFIRMED' } as never)).toBe(true);
    expect(isActivePlan({ ...(base as object), state: 'CANCELLED' } as never)).toBe(false);
  });
});

describe('opening context', () => {
  it('words the card from my side or theirs', () => {
    expect(openingCopy({ fromUserId: THEM, note: 'Love it', target: { type: 'prompt', id: 'p' } }, ME, 'Sam')).toEqual({
      title: 'Sam liked your answer',
      noteLabel: "Sam's note",
    });
    expect(openingCopy({ fromUserId: ME, note: '', target: { type: 'photo', id: 'x' } }, ME, 'Sam')).toEqual({
      title: "You liked Sam's photo",
      noteLabel: undefined,
    });
    expect(openingCopy({ fromUserId: ME, note: '', target: null }, ME, 'Sam').title).toBe("You liked Sam's profile");
  });

  it('builds starters from the target and the note', () => {
    expect(buildStarters(undefined, ME)).toEqual([]);
    const toMe = buildStarters({ fromUserId: THEM, note: 'Hi!', target: { type: 'voice', id: 'v' } }, ME);
    expect(toMe).toHaveLength(2);
    expect(toMe[0]).toMatch(/voice note/);
    const fromMe = buildStarters({ fromUserId: ME, note: '', target: { type: 'prompt', id: 'p' } }, ME);
    expect(fromMe).toEqual(['I really liked your answer. What is the story behind it?']);
  });

  it('thanks a received Sync Signal as a signal; the sender keeps the item starter', () => {
    const theirs = buildStarters(
      { fromUserId: THEM, note: 'Hi', target: { type: 'photo', id: 'p' }, source: 'signal' },
      ME,
    );
    expect(theirs[0]).toBe('Thank you for the Sync Signal, that made my day!');
    const mine = buildStarters({ fromUserId: ME, note: 'Hi', target: { type: 'photo', id: 'p' }, source: 'signal' }, ME);
    expect(mine[0]).not.toBe('Thank you for the Sync Signal, that made my day!');
  });

  it('labels a Sync Signal context as a Sync Signal, from either side', () => {
    const theirs = openingCopy({ fromUserId: THEM, note: 'Hi', target: { type: 'photo', id: 'x' }, source: 'signal' }, ME, 'Sam');
    expect(theirs).toEqual({ title: 'Sam sent you a Sync Signal', noteLabel: "Sam's Sync Signal" });
    const mine = openingCopy({ fromUserId: ME, note: 'Hi', target: null, source: 'signal' }, ME, 'Sam');
    expect(mine).toEqual({ title: 'You sent Sam a Sync Signal', noteLabel: 'Your Sync Signal' });
  });

  it('leaves a like context unchanged', () => {
    expect(openingCopy({ fromUserId: THEM, note: 'x', target: null, source: 'like' }, ME, 'Sam').title).toBe(
      'Sam liked your profile',
    );
  });
});
