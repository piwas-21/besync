import { ALLOWED_PROPERTIES, sanitizeProperties } from '../analyticsEvents';

describe('sanitizeProperties', () => {
  it('keeps only listed keys with an allowed value', () => {
    expect(sanitizeProperties('verification_submitted', { method: 'phone', email: 'a@b.c' })).toEqual({ method: 'phone' });
    expect(sanitizeProperties('verification_submitted', { method: '+31612345678' })).toBeUndefined();
  });

  it('drops everything for an event without properties and for non-objects', () => {
    expect(sanitizeProperties('app_open', { anything: 'x' })).toBeUndefined();
    expect(sanitizeProperties('app_open', undefined)).toBeUndefined();
    expect(sanitizeProperties('verification_submitted', 'phone')).toBeUndefined();
  });

  it('lists every event of the whitelist', () => {
    expect(Object.keys(ALLOWED_PROPERTIES)).toContain('match_created');
  });
});
