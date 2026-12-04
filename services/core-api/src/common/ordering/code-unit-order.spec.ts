import { byCodeUnit } from './code-unit-order';

describe('byCodeUnit', () => {
  it('orders by UTF-16 code unit, which is not the locale order', () => {
    const values = ['é', 'f', 'B', 'a', '_', '1'];
    expect([...values].sort(byCodeUnit)).toEqual(['1', 'B', '_', 'a', 'f', 'é']);
    expect([...values].sort((x, y) => x.localeCompare(y))).not.toEqual(
      [...values].sort(byCodeUnit)
    );
  });

  it('matches the default sort, so stored canonical keys keep their order', () => {
    const ids = [
      'f0c1d6e2-0000-4000-8000-000000000002',
      '0a9b8c7d-0000-4000-8000-000000000001',
      'f0c1d6e2-0000-4000-8000-000000000001',
    ];
    expect([...ids].sort(byCodeUnit)).toEqual([...ids].sort());
  });

  it('returns 0 for equal strings and is antisymmetric', () => {
    expect(byCodeUnit('abc', 'abc')).toBe(0);
    expect(byCodeUnit('a', 'b')).toBe(-1);
    expect(byCodeUnit('b', 'a')).toBe(1);
  });
});
