import type { PhotoRecord } from '../../../../api/photos';
import {
  applyOrder,
  buildSlots,
  hideForRemoval,
  isEmptySlotKey,
  mainChanged,
  makeMainOrder,
  moveByOffset,
  moveId,
  normalizeAfterDrop,
  placeAt,
  reorderPayload,
  restoreRemoval,
  sameOrder,
  toDisplayOrder,
} from '../photoGridModel';

const photo = (id: string, order: number, isPrimary = false): PhotoRecord => ({
  id,
  url: `https://cdn/${id}.jpg`,
  isPrimary,
  isLive: true,
  order,
  createdAt: '2026-01-01T00:00:00Z',
});

const ids = (photos: readonly PhotoRecord[]) => photos.map((p) => p.id);

describe('toDisplayOrder', () => {
  it('sorts by order and moves the primary photo to the front without touching the rest', () => {
    const list = [photo('c', 2), photo('a', 0), photo('b', 1, true), photo('d', 3)];
    expect(ids(toDisplayOrder(list))).toEqual(['b', 'a', 'c', 'd']);
  });

  it('leaves an already-first primary alone and does not mutate its input', () => {
    const list = [photo('b', 1), photo('a', 0, true)];
    const copy = [...list];
    expect(ids(toDisplayOrder(list))).toEqual(['a', 'b']);
    expect(list).toEqual(copy);
  });

  it('keeps plain order when nothing is primary', () => {
    expect(ids(toDisplayOrder([photo('b', 1), photo('a', 0)]))).toEqual(['a', 'b']);
  });
});

describe('buildSlots', () => {
  it('fills six slots: photos first, then empty ones with stable keys', () => {
    const slots = buildSlots([photo('a', 0), photo('b', 1)]);
    expect(slots).toHaveLength(6);
    expect(slots.map((s) => s.kind)).toEqual(['photo', 'photo', 'empty', 'empty', 'empty', 'empty']);
    expect(slots.map((s) => s.key)).toEqual(['a', 'b', 'empty-2', 'empty-3', 'empty-4', 'empty-5']);
    expect(isEmptySlotKey('empty-2')).toBe(true);
    expect(isEmptySlotKey('a')).toBe(false);
  });

  it('has no empty slot when full', () => {
    const six = Array.from({ length: 6 }, (_, i) => photo(`p${i}`, i));
    expect(buildSlots(six).every((s) => s.kind === 'photo')).toBe(true);
  });
});

describe('moving photos', () => {
  it('moveId moves one item and ignores impossible moves', () => {
    expect(moveId(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveId(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveId(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
    expect(moveId(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });

  it('make main puts the photo first and keeps the rest in order', () => {
    expect(makeMainOrder(['a', 'b', 'c', 'd'], 'c')).toEqual(['c', 'a', 'b', 'd']);
    expect(makeMainOrder(['a', 'b'], 'a')).toEqual(['a', 'b']);
    expect(makeMainOrder(['a', 'b'], 'zzz')).toEqual(['a', 'b']);
  });

  it('screen reader moves step by one and stop at both edges', () => {
    expect(moveByOffset(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveByOffset(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveByOffset(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveByOffset(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });

  it('knows when the main photo changes', () => {
    expect(mainChanged(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(mainChanged(['a', 'b', 'c'], ['a', 'c', 'b'])).toBe(false);
    expect(sameOrder(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(sameOrder(['a', 'b'], ['b', 'a'])).toBe(false);
  });
});

describe('normalizeAfterDrop', () => {
  it('keeps filled photos first whatever the library did with the empty slots', () => {
    expect(normalizeAfterDrop(['empty-2', 'b', 'a', 'empty-3', 'empty-4', 'empty-5'])).toEqual(['b', 'a']);
    expect(normalizeAfterDrop(['b', 'a', 'empty-2'])).toEqual(['b', 'a']);
  });
});

describe('pending removal', () => {
  const list = [photo('a', 0), photo('b', 1), photo('c', 2)];

  it('hides the photo at once and remembers where it was', () => {
    const hidden = hideForRemoval(list, 'b');
    expect(hidden && ids(hidden.visible)).toEqual(['a', 'c']);
    expect(hidden?.pending.index).toBe(1);
    expect(hideForRemoval(list, 'nope')).toBeNull();
  });

  it('undo restores the photo at its old index', () => {
    const hidden = hideForRemoval(list, 'b')!;
    expect(ids(restoreRemoval(hidden.visible, hidden.pending))).toEqual(['a', 'b', 'c']);
    const first = hideForRemoval(list, 'a')!;
    expect(ids(restoreRemoval(first.visible, first.pending))).toEqual(['a', 'b', 'c']);
  });

  it('undo clamps to the end when the list got shorter and never duplicates', () => {
    const hidden = hideForRemoval(list, 'c')!;
    expect(ids(restoreRemoval([photo('a', 0)], hidden.pending))).toEqual(['a', 'c']);
    expect(ids(restoreRemoval(list, hidden.pending))).toEqual(['a', 'b', 'c']);
  });

  it('the reorder payload carries the hidden photo at the end exactly once', () => {
    expect(reorderPayload(['b', 'a'], ['c'])).toEqual(['b', 'a', 'c']);
    expect(reorderPayload(['b', 'a'], [])).toEqual(['b', 'a']);
    expect(reorderPayload(['b', 'c'], ['c'])).toEqual(['b', 'c']);
  });
});

describe('applyOrder and placeAt', () => {
  it('reorders photo records to match an id list', () => {
    const list = [photo('a', 0), photo('b', 1)];
    expect(ids(applyOrder(list, ['b', 'a']))).toEqual(['b', 'a']);
    expect(ids(applyOrder(list, ['b', 'x']))).toEqual(['b']);
  });

  it('places a new id at an index, removing an earlier copy', () => {
    expect(placeAt(['a', 'c', 'n'], 'n', 1)).toEqual(['a', 'n', 'c']);
    expect(placeAt(['a', 'c'], 'n', 99)).toEqual(['a', 'c', 'n']);
    expect(placeAt(['a', 'c'], 'n', -3)).toEqual(['n', 'a', 'c']);
  });
});
