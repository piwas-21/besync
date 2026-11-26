/**
 * Version parsing and comparison.
 */

import { compareVersions, parseVersion } from './app-version';

const cmp = (a: string, b: string) => compareVersions(parseVersion(a)!, parseVersion(b)!);

describe('parseVersion', () => {
  it.each([
    ['1.2.3', [1, 2, 3]],
    [' 1.2.3 ', [1, 2, 3]],
    ['v2.0.1', [2, 0, 1]],
    ['1.2.3-beta.1', [1, 2, 3]],
    ['1.2.3+build.7', [1, 2, 3]],
    ['1.2.3-rc.1+exp.sha', [1, 2, 3]],
    ['1.4', [1, 4, 0]],
    ['7', [7, 0, 0]],
  ])('parses %j', (raw, expected) => {
    expect(parseVersion(raw)).toEqual(expected);
  });

  it.each([
    undefined,
    null,
    42,
    ['1.2.3'],
    '',
    '   ',
    'abc',
    '1.2.3.4',
    '1..3',
    '-1.0.0',
    '1.2.x',
    'latest',
    '1.2.3 beta',
    '9999999999.0.0',
    `1.0.0-${'a'.repeat(80)}`,
  ])('returns null for %j', (raw) => {
    expect(parseVersion(raw)).toBeNull();
  });
});

describe('compareVersions', () => {
  it('compares numerically, not as text (1.10.0 is above 1.9.9)', () => {
    expect(cmp('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(cmp('1.9.9', '1.10.0')).toBeLessThan(0);
    expect(cmp('2.0.0', '1.99.99')).toBeGreaterThan(0);
    expect(cmp('1.2.10', '1.2.9')).toBeGreaterThan(0);
  });

  it('is 0 for equal versions, including a missing minor/patch', () => {
    expect(cmp('1.2.3', '1.2.3')).toBe(0);
    expect(cmp('1.4', '1.4.0')).toBe(0);
  });

  it('ignores pre-release and build tags', () => {
    expect(cmp('1.2.0-beta.1', '1.2.0')).toBe(0);
    expect(cmp('1.2.0', '1.2.0-rc.9')).toBe(0);
    expect(cmp('1.2.0+7', '1.2.0+3')).toBe(0);
    expect(cmp('1.1.9-beta', '1.2.0')).toBeLessThan(0);
  });
});
