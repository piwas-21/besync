import { filterButtonLabel, likesLeftLabel } from '../deckLabels';
import { t, tp } from '../../../i18n';

describe('likesLeftLabel', () => {
  it('is absent without a daily allowance', () => {
    expect(likesLeftLabel(false, 5)).toBeUndefined();
  });

  it('counts the likes left while some remain', () => {
    expect(likesLeftLabel(true, 3)).toBe(tp('discover.header.likesLeft', 3));
  });

  it('says none are left at zero', () => {
    expect(likesLeftLabel(true, 0)).toBe(t('discover.header.noLikesLeft'));
  });
});

describe('filterButtonLabel', () => {
  it('announces the active filter count', () => {
    expect(filterButtonLabel(2)).toBe(t('discover.filters.button.a11yActive', { count: 2 }));
  });

  it('uses the plain label with no filters', () => {
    expect(filterButtonLabel(0)).toBe(t('discover.filters.button.a11y'));
  });
});
