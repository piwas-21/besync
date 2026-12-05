import { errorMessage, formatDate, pauseHint } from '../premiumText';
import { t, tp } from '../../../i18n';

const NOW = Date.parse('2026-01-01T00:00:00.000Z');
const IN_3_DAYS = '2026-01-04T00:00:00.000Z';

describe('pauseHint', () => {
  it('says none are left when no pauses remain, even with days left', () => {
    expect(pauseHint(0, IN_3_DAYS, NOW)).toBe(t('premium.pause.none'));
  });

  it('says no days when the pass has expired or has no expiry', () => {
    expect(pauseHint(1, '2025-12-01T00:00:00.000Z', NOW)).toBe(t('premium.pause.noDays'));
    expect(pauseHint(1, null, NOW)).toBe(t('premium.pause.noDays'));
  });

  it('shows what a pause holds otherwise', () => {
    expect(pauseHint(2, IN_3_DAYS, NOW)).toBe(tp('premium.pause.hint', 3));
  });
});

describe('formatDate / errorMessage', () => {
  it('formats nothing for a missing date', () => {
    expect(formatDate(null)).toBe('');
  });

  it('formats a date as text', () => {
    expect(formatDate(IN_3_DAYS)).not.toBe('');
  });

  it('uses the error message when present, the generic one otherwise', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
    expect(errorMessage(new Error(''))).toBe(t('toast.genericError'));
    expect(errorMessage('x')).toBe(t('toast.genericError'));
  });
});
