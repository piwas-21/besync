import { compareIds } from './entitlement-locks';

describe('compareIds', () => {
  it('orders ids by code unit, like the held-lock check in lockUsers', () => {
    const ids = [
      'b1d0a1e2-0000-4000-8000-000000000002',
      'B1d0a1e2-0000-4000-8000-000000000003',
      'a1d0a1e2-0000-4000-8000-000000000001',
      '01d0a1e2-0000-4000-8000-000000000000',
    ];

    const sorted = [...ids].sort(compareIds);

    expect(sorted).toEqual([
      '01d0a1e2-0000-4000-8000-000000000000',
      'B1d0a1e2-0000-4000-8000-000000000003',
      'a1d0a1e2-0000-4000-8000-000000000001',
      'b1d0a1e2-0000-4000-8000-000000000002',
    ]);
    for (let i = 1; i < sorted.length; i += 1) {
      expect(sorted[i - 1]! < sorted[i]!).toBe(true);
    }
  });

  it('returns 0 for equal ids', () => {
    expect(compareIds('x', 'x')).toBe(0);
  });
});
