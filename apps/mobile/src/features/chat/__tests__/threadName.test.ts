import { isUnknownThreadName } from '../threadName';
import { t } from '../../../i18n';

describe('isUnknownThreadName (T-100)', () => {
  it('flags the placeholder titles and empty names', () => {
    expect(isUnknownThreadName(t('dates.push.fallbackName'))).toBe(true);
    expect(isUnknownThreadName('Chat')).toBe(true);
    expect(isUnknownThreadName('')).toBe(true);
    expect(isUnknownThreadName(null)).toBe(true);
  });

  it('accepts a real name', () => {
    expect(isUnknownThreadName('Sam')).toBe(false);
  });
});
