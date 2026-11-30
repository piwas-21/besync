import { passDaysLeft } from '../passDaysLeft';

const NOW = Date.parse('2030-01-01T12:00:00Z');

describe('passDaysLeft', () => {
  it('counts a started day as a day', () => {
    expect(passDaysLeft('2030-01-31T12:00:00Z', NOW)).toBe(30);
    expect(passDaysLeft('2030-01-02T00:00:00Z', NOW)).toBe(1);
  });

  it('is 0 for a missing, invalid or past expiry', () => {
    expect(passDaysLeft(null, NOW)).toBe(0);
    expect(passDaysLeft(undefined, NOW)).toBe(0);
    expect(passDaysLeft('not a date', NOW)).toBe(0);
    expect(passDaysLeft('2029-12-31T00:00:00Z', NOW)).toBe(0);
  });
});
