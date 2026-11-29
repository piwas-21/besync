/**
 * The order passes are listed in: the short pass first, then the longer one (the server's product
 * ids, subscription.products.ts). Unknown products go last in the store's order. Nothing is
 * ranked as "best value" and nothing is preselected.
 */

export const PASS_ORDER: readonly string[] = ['premium_1m', 'premium_3m'];

interface WithProduct {
  product: { identifier: string };
}

const rank = (identifier: string): number => {
  const index = PASS_ORDER.indexOf(identifier);
  return index === -1 ? PASS_ORDER.length : index;
};

/** A new, sorted array; the input is left untouched. Stable for equal ranks. */
export function orderPasses<T extends WithProduct>(packages: readonly T[]): T[] {
  return packages
    .map((pkg, index) => ({ pkg, index, rank: rank(pkg.product.identifier) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ pkg }) => pkg);
}
