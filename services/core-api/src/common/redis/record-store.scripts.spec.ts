import { parseFields, parseReserve } from './record-store.scripts';

describe('parseFields', () => {
  it('turns a flat reply into a record', () => {
    expect(parseFields(['a', '1', 'b', 2])).toEqual({ a: '1', b: '2' });
  });

  it('returns null for an empty reply', () => {
    expect(parseFields([])).toBeNull();
  });
});

describe('parseReserve', () => {
  it('reads the record after an ok code', () => {
    expect(parseReserve([1, 'a', '1', 'n', 3])).toEqual({
      outcome: 'ok',
      record: { a: '1', n: '3' },
    });
  });

  it.each([
    [0, 'missing'],
    [-1, 'mismatch'],
    [-2, 'disallowed'],
    [-3, 'full'],
    [-4, 'expired'],
    [-99, 'missing'],
  ])('maps code %s to %s', (code, outcome) => {
    expect(parseReserve([code])).toEqual({ outcome });
  });
});
