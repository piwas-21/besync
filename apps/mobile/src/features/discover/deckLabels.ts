import { t, tp } from '../../i18n';

/** The header's likes-left line: absent without a daily allowance, "none left" at zero. */
export function likesLeftLabel(hasAllowance: boolean, remainingPicks: number): string | undefined {
  if (!hasAllowance) return undefined;
  if (remainingPicks > 0) return tp('discover.header.likesLeft', remainingPicks);
  return t('discover.header.noLikesLeft');
}

/** The filter button's accessibility label: it announces how many filters are active. */
export function filterButtonLabel(filterCount: number): string {
  if (filterCount > 0) return t('discover.filters.button.a11yActive', { count: filterCount });
  return t('discover.filters.button.a11y');
}
