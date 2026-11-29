import { orderPasses } from '../passOrder';

const pkg = (identifier: string) => ({ identifier: `$rc_${identifier}`, product: { identifier } });

describe('orderPasses', () => {
  it('lists premium_1m, then premium_3m, then unknown products in store order', () => {
    const input = [pkg('mystery_b'), pkg('premium_3m'), pkg('mystery_a'), pkg('premium_1m')];
    expect(orderPasses(input).map((p) => p.product.identifier)).toEqual([
      'premium_1m',
      'premium_3m',
      'mystery_b',
      'mystery_a',
    ]);
  });

  it('returns a new array and leaves the input untouched', () => {
    const input = [pkg('premium_3m'), pkg('premium_1m')];
    const out = orderPasses(input);
    expect(out).not.toBe(input);
    expect(input.map((p) => p.product.identifier)).toEqual(['premium_3m', 'premium_1m']);
  });
});
