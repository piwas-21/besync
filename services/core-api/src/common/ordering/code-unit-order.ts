/**
 * Orders strings by UTF-16 code unit: the order `Array.prototype.sort()` uses without a
 * comparator. Use it where the order builds a canonical key, an id pair or a lock order.
 * Unlike `localeCompare` it never depends on the runtime's locale or ICU data, so every
 * instance agrees on it.
 */
export function byCodeUnit(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
