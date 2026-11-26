import { assertJwtSecret, parseDurationSeconds } from './jwt-config';

const STRONG = 'f3a9c1d27be84d56a0b1c2d3e4f5061728394a5b6c7d8e9f001122334455aabb';

describe('assertJwtSecret', () => {
  it('accepts a long random secret in production', () => {
    expect(assertJwtSecret(STRONG, 'production')).toBe(STRONG);
  });

  it('rejects a short secret in production', () => {
    expect(() => assertJwtSecret('short-secret-31-bytes-aaaaaaaaa', 'production')).toThrow(/at least 32 bytes/);
  });

  it('accepts exactly 32 bytes, rejects 31', () => {
    const exactly32 = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    expect(Buffer.byteLength(exactly32)).toBe(32);
    expect(assertJwtSecret(exactly32, 'production')).toBe(exactly32);
    expect(() => assertJwtSecret(exactly32.slice(1), 'production')).toThrow();
  });

  it.each([
    'your-super-secret-jwt-key-change-this',
    'please-change-this-to-something-long-and-random-1234',
    'CHANGEME-CHANGEME-CHANGEME-CHANGEME-CHANGEME',
    'my-jwt-secret-that-is-long-enough-to-pass-length',
    'this-is-just-an-example-secret-value-1234567890',
  ])('rejects the placeholder %p in production', (secret) => {
    expect(() => assertJwtSecret(secret, 'production')).toThrow(/placeholder|at least 32/);
  });

  it('treats a missing NODE_ENV as production', () => {
    expect(() => assertJwtSecret('short', undefined)).toThrow();
  });

  it('is lenient in development and test (but never accepts an empty secret)', () => {
    expect(assertJwtSecret('dev', 'development')).toBe('dev');
    expect(assertJwtSecret('test-secret', 'test')).toBe('test-secret');
    expect(() => assertJwtSecret('', 'development')).toThrow(/not configured/);
    expect(() => assertJwtSecret(undefined, 'test')).toThrow(/not configured/);
  });
});

describe('parseDurationSeconds', () => {
  it.each([
    ['90s', 90],
    ['15m', 900],
    ['12h', 43200],
    ['30d', 2592000],
    ['600', 600],
    [900, 900],
  ])('%p -> %p seconds', (input, expected) => {
    expect(parseDurationSeconds(input)).toBe(expected);
  });

  it.each(['', 'soon', '15 minutes', '-5m', '0m', '1.5h'])('rejects %p', (input) => {
    expect(() => parseDurationSeconds(input)).toThrow(/Invalid duration/);
  });
});
