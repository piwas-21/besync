import {
  buildChatItems,
  normalizeSearch,
  searchConversations,
  sectionConversations,
  splitOlderChats,
} from '../sectionConversations';
import { conversation, talking } from './fixtures';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');
const DAY = 86_400_000;

const named = (id: string, name: string, at: string, extra = {}) =>
  talking(id, at, {
    participants: [
      { id: 'me', name: 'Me', photoUrl: null },
      { id: `them-${id}`, name, photoUrl: null },
    ],
    ...extra,
  });

const list = [
  named('a', 'Zoë Jansen', '2026-11-29T09:00:00.000Z'),
  named('b', 'Anna', '2026-11-01T09:00:00.000Z'),
  named('c', 'Bram', '2026-11-02T09:00:00.000Z', { yourTurn: true }),
  named('d', 'Chloé', '2026-10-01T09:00:00.000Z', { closed: true, closedAt: '2026-10-02T09:00:00.000Z' }),
  conversation('e', { createdAt: '2026-10-01T00:00:00.000Z' }),
];

describe('searchConversations', () => {
  it('matches the display name, ignoring case and accents, as a substring', () => {
    expect(searchConversations(list, 'ZOE', 'me').map((c) => c.id)).toEqual(['a']);
    expect(searchConversations(list, ' chloe ', 'me').map((c) => c.id)).toEqual(['d']);
    expect(searchConversations(list, 'an', 'me').map((c) => c.id)).toEqual(['a', 'b']);
    expect(searchConversations(list, 'nobody', 'me')).toEqual([]);
  });

  it('returns a copy of everything for an empty query', () => {
    const all = searchConversations(list, '  ', 'me');
    expect(all).toHaveLength(list.length);
    expect(all).not.toBe(list);
    expect(normalizeSearch('  Zoë ')).toBe('zoe');
  });
});

describe('splitOlderChats', () => {
  it('moves only open their-turn chats quiet for 14+ days', () => {
    const { sections, older } = splitOlderChats(sectionConversations(list), NOW);
    expect(older.map((c) => c.id)).toEqual(['b']);
    expect(sections.theirTurn.map((c) => c.id)).toEqual(['a']);
    // never hidden: owed replies, closed chats, new matches
    expect(sections.yourTurn.map((c) => c.id)).toEqual(['c']);
    expect(sections.closed.map((c) => c.id)).toEqual(['d']);
    expect(sections.newMatches.map((c) => c.id)).toEqual(['e']);
  });

  it('counts exactly 14 days as older and one second less as not', () => {
    const edge = [
      named('x', 'X', new Date(NOW - 14 * DAY + 1000).toISOString()),
      named('y', 'Y', new Date(NOW - 14 * DAY).toISOString()),
    ];
    expect(splitOlderChats(sectionConversations(edge), NOW).older.map((c) => c.id)).toEqual(['y']);
  });

  it('does not mutate its input', () => {
    const sections = sectionConversations(list);
    const before = sections.theirTurn.map((c) => c.id);
    splitOlderChats(sections, NOW);
    expect(sections.theirTurn.map((c) => c.id)).toEqual(before);
  });
});

describe('buildChatItems', () => {
  it('puts a collapsed "Older chats" row last and the rows only when expanded', () => {
    const collapsed = buildChatItems(list, { me: 'me', now: NOW });
    expect(collapsed[collapsed.length - 1]).toMatchObject({ type: 'olderToggle', count: 1, expanded: false });
    expect(collapsed.some((i) => i.type === 'conversation' && i.conversation.id === 'b')).toBe(false);

    const open = buildChatItems(list, { me: 'me', now: NOW, olderExpanded: true });
    expect(open[open.length - 2]).toMatchObject({ type: 'olderToggle', expanded: true });
    expect(open[open.length - 1]).toMatchObject({ type: 'conversation', conversation: { id: 'b' } });
  });

  it('has no older row when nothing is old', () => {
    expect(buildChatItems([list[0]], { me: 'me', now: NOW }).some((i) => i.type === 'olderToggle')).toBe(false);
  });

  it('ignores groups while searching and shows every match, even an older one', () => {
    const found = buildChatItems(list, { me: 'me', now: NOW, query: 'anna' });
    expect(found.some((i) => i.type === 'olderToggle')).toBe(false);
    expect(found.filter((i) => i.type === 'conversation').map((i) => i.key)).toEqual(['b']);
  });

  it('returns an empty list when nothing matches', () => {
    expect(buildChatItems(list, { me: 'me', now: NOW, query: 'zzz' })).toEqual([]);
  });
});
