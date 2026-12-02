/**
 * What is free and what a pass adds. Pure data, no prices (prices come from the store only).
 * The numbers mirror core-api: DEFAULT_DAILY_PICKS / PREMIUM_DAILY_PICKS (discovery.service) and
 * FREE_DAILY_LIMIT / PREMIUM_DAILY_LIMIT (sync-signal.service). Only list what exists today.
 */

import type { TranslationKey } from '../../i18n';

/** A number is shown as is; true means included, false means not included. */
export type BenefitValue = number | boolean;

export interface Benefit {
  readonly id: string;
  readonly labelKey: TranslationKey;
  readonly freeValue: BenefitValue;
  readonly premiumValue: BenefitValue;
  /** Explanation shown in the (i) sheet; may use {free} and {premium}. */
  readonly infoKey: TranslationKey;
}

const row = (
  id: string,
  name: string,
  freeValue: BenefitValue,
  premiumValue: BenefitValue,
): Benefit =>
  Object.freeze({
    id,
    labelKey: `premium.benefit.${name}.label` as TranslationKey,
    freeValue,
    premiumValue,
    infoKey: `premium.benefit.${name}.info` as TranslationKey,
  });

export const BENEFITS: readonly Benefit[] = Object.freeze([
  row('daily-picks', 'picks', 10, 25),
  row('sync-signals', 'signals', 1, 5),
  row('likes-received', 'likesReceived', false, true),
  // T-228: mirrors PREMIUM_FILTER_KEYS (core-api connection/config/filter-tiers.ts); drop this row if that list is emptied
  row('advanced-filters', 'advancedFilters', false, true),
  row('verification', 'verification', true, true),
  row('block-report', 'safety', true, true),
  row('messaging', 'messaging', true, true),
  row('likes-with-notes', 'notes', true, true),
  row('date-planning', 'dates', true, true),
]);
