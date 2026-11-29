import { buildMailtoUrl, DEFAULT_SUPPORT_EMAIL, resolveSupportEmail } from '../supportEmail';

describe('resolveSupportEmail', () => {
  it('defaults when unset, null or blank', () => {
    expect(resolveSupportEmail(undefined)).toBe(DEFAULT_SUPPORT_EMAIL);
    expect(resolveSupportEmail(null)).toBe(DEFAULT_SUPPORT_EMAIL);
    expect(resolveSupportEmail('   ')).toBe(DEFAULT_SUPPORT_EMAIL);
    expect(DEFAULT_SUPPORT_EMAIL).toBe('support@besync.app');
  });
  it('uses the trimmed configured address', () => {
    expect(resolveSupportEmail('  help@example.test ')).toBe('help@example.test');
  });
});

describe('buildMailtoUrl', () => {
  it('encodes the subject', () => {
    expect(buildMailtoUrl('a@b.test', 'Help & safety: hi')).toBe('mailto:a@b.test?subject=Help%20%26%20safety%3A%20hi');
  });
  it('omits the query without a subject', () => {
    expect(buildMailtoUrl('a@b.test')).toBe('mailto:a@b.test');
  });
});
