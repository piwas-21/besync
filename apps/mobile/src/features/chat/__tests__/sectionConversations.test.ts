import {
  formatListTime,
  isQuiet,
  markClosed,
  QUIET_AFTER_DAYS,
  sectionConversations,
  toListItems,
} from '../sectionConversations';
import { conversation, talking } from './fixtures';

const NOW = Date.parse('2026-11-29T12:00:00.000Z');

describe('sectionConversations', () => {
  const list = [
    talking('theirs', '2026-11-29T09:00:00.000Z'),
    conversation('new'),
    talking('closed', '2026-11-28T09:00:00.000Z', { closed: true, closedAt: '2026-11-28T10:00:00.000Z' }),
    talking('mine-old', '2026-11-20T09:00:00.000Z', { yourTurn: true }),
    talking('mine-new', '2026-11-29T11:00:00.000Z', { yourTurn: true }),
  ];

  it('groups new matches / your turn / their turn / closed', () => {
    const s = sectionConversations(list);
    expect(s.newMatches.map((c) => c.id)).toEqual(['new']);
    expect(s.yourTurn.map((c) => c.id)).toEqual(['mine-new', 'mine-old']);
    expect(s.theirTurn.map((c) => c.id)).toEqual(['theirs']);
    expect(s.closed.map((c) => c.id)).toEqual(['closed']);
  });

  it('does not reorder the input list', () => {
    const ids = list.map((c) => c.id);
    sectionConversations(list);
    expect(list.map((c) => c.id)).toEqual(ids);
  });

  it('builds the flat list: new matches row, your-turn header, rows, their turn, closed last', () => {
    const items = toListItems(sectionConversations(list), NOW);
    expect(items.map((i) => i.key)).toEqual([
      'new-matches',
      'h-your-turn',
      'mine-new',
      'mine-old',
      'h-their-turn',
      'theirs',
      'h-closed',
      'closed',
    ]);
    const old = items.find((i) => i.key === 'mine-old');
    expect(old).toMatchObject({ type: 'conversation', section: 'yourTurn', quiet: true });
    expect(items.find((i) => i.key === 'closed')).toMatchObject({ section: 'closed', quiet: false });
  });

  it('leaves out empty sections', () => {
    expect(toListItems(sectionConversations([conversation('a')]), NOW).map((i) => i.type)).toEqual(['newMatches']);
    expect(toListItems(sectionConversations([]), NOW)).toEqual([]);
  });
});

describe('isQuiet', () => {
  it('is quiet after 5 days without a message (the backend reminder), never when closed or new', () => {
    expect(QUIET_AFTER_DAYS).toBe(5);
    expect(isQuiet(talking('a', '2026-11-24T12:00:00.000Z'), NOW)).toBe(true);
    expect(isQuiet(talking('a', '2026-11-24T13:00:00.000Z'), NOW)).toBe(false);
    expect(isQuiet(talking('a', '2026-11-01T00:00:00.000Z', { closed: true }), NOW)).toBe(false);
    expect(isQuiet(conversation('a'), NOW)).toBe(false);
  });
});

describe('markClosed', () => {
  it('returns a new list with the one conversation closed', () => {
    const list = [talking('a', '2026-11-29T09:00:00.000Z', { yourTurn: true }), conversation('b')];
    const next = markClosed(list, 'a', '2026-11-29T12:00:00.000Z');
    expect(next[0]).toMatchObject({ closed: true, closedAt: '2026-11-29T12:00:00.000Z', yourTurn: false });
    expect(next[1]).toBe(list[1]);
    expect(list[0].closed).toBe(false);
  });
});

describe('formatListTime', () => {
  const now = new Date(2026, 10, 29, 15, 0);
  it('shows a clock time today, Yesterday, then the day', () => {
    expect(formatListTime(new Date(2026, 10, 29, 9, 5).toISOString(), now)).toBe('09:05');
    expect(formatListTime(new Date(2026, 10, 28, 9, 5).toISOString(), now)).toBe('Yesterday');
    expect(formatListTime(new Date(2026, 10, 5, 9, 5).toISOString(), now)).toBe('5 Nov');
    expect(formatListTime('nope', now)).toBe('');
  });
});
