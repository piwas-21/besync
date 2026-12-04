import type { DiscoveryProfile } from '../../../api/discover';
import { deckReducer, initialDeckState, isDeckDone, statusOf, type DeckState } from '../deckState';

const profile = (id: string) => ({ id }) as unknown as DiscoveryProfile;
const ready = (ids: string[], extra: Partial<DeckState> = {}): DeckState => ({
  ...initialDeckState,
  status: 'ready',
  queue: ids.map(profile),
  remainingPicks: 5,
  dailyLimit: 10,
  ...extra,
});

describe('deckReducer', () => {
  it('loads a fresh feed with nothing seen and no restored card', () => {
    const next = deckReducer(ready(['x'], { seen: 3, restoredId: 'x' }), {
      type: 'loaded',
      queue: [profile('a')],
      remainingPicks: 2,
      dailyLimit: 10,
    });
    expect(next).toMatchObject({ status: 'ready', seen: 0, remainingPicks: 2, restoredId: null });
    expect(next.queue.map((p) => p.id)).toEqual(['a']);
  });

  it('advances past a card and spends a pick only for a like', () => {
    const passed = deckReducer(ready(['a', 'b']), { type: 'advance', id: 'a', spentPick: false });
    expect(passed.queue.map((p) => p.id)).toEqual(['b']);
    expect(passed).toMatchObject({ seen: 1, remainingPicks: 5 });
    const liked = deckReducer(ready(['a'], { remainingPicks: 0 }), { type: 'advance', id: 'a', spentPick: true });
    expect(liked.remainingPicks).toBe(0);
  });

  it('restores a passed card on top, moving rather than duplicating a queued one', () => {
    const restored = deckReducer(ready(['b'], { seen: 1 }), { type: 'restore', profile: profile('a') });
    expect(restored.queue.map((p) => p.id)).toEqual(['a', 'b']);
    expect(restored).toMatchObject({ seen: 0, restoredId: 'a' });
    const moved = deckReducer(ready(['b', 'a'], { seen: 1 }), { type: 'restore', profile: profile('a') });
    expect(moved.queue.map((p) => p.id)).toEqual(['a', 'b']);
    expect(moved.seen).toBe(1);
  });

  it('marks today as used up and removes a card', () => {
    expect(deckReducer(ready(['a'], { restoredId: 'a' }), { type: 'limitReached' })).toMatchObject({
      remainingPicks: 0,
      restoredId: null,
    });
    expect(deckReducer(ready(['a', 'b']), { type: 'remove', id: 'a' }).queue.map((p) => p.id)).toEqual(['b']);
  });
});

describe('isDeckDone', () => {
  it('is done on an empty queue or without picks, unless the restored card is on top', () => {
    expect(isDeckDone(ready([]))).toBe(true);
    expect(isDeckDone(ready(['a'], { remainingPicks: 0 }))).toBe(true);
    expect(isDeckDone(ready(['a'], { remainingPicks: 0, restoredId: 'a' }))).toBe(false);
    expect(isDeckDone(ready(['a']))).toBe(false);
    expect(isDeckDone({ ...ready([]), status: 'loading' })).toBe(false);
  });
});

describe('statusOf', () => {
  it('reads the HTTP status of an axios-like error', () => {
    expect(statusOf({ response: { status: 404 } })).toBe(404);
    expect(statusOf(new Error('x'))).toBeUndefined();
    expect(statusOf(null)).toBeUndefined();
  });
});
