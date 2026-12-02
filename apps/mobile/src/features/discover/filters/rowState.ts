import { t } from '../../../i18n';
import type { PrefKey } from './types';

/** A Premium row for someone without Premium: `locked` has nothing saved, `paused` keeps a saved value. */
export type PremiumState = 'locked' | 'paused';

export type RowLock = 'add' | 'show' | null;

export interface RowInput {
  prefKey: PrefKey;
  summary: string | null;
  dealbreaker: boolean;
  lock: RowLock;
  premium: PremiumState | null;
}

/** Which of the three looks a row has: a normal one, one closed until the person answers, or a Premium one. */
export type RowKind = 'normal' | 'locked' | 'gated';

/** What a row shows and says, worked out once from its inputs (no React here). */
export interface RowState {
  kind: RowKind;
  paused: boolean;
  /** The row holds a value (or a paused one): it shows an × instead of a chevron. */
  set: boolean;
  valueText: string;
  spoken: string;
  showDealbreaker: boolean;
  testID: string;
  hint: string | undefined;
}

const kindOf = ({ premium, lock, summary }: RowInput): RowKind => {
  if (premium !== null) return 'gated';
  return lock !== null && summary === null ? 'locked' : 'normal';
};

const valueTextOf = (kind: RowKind, paused: boolean, input: RowInput): string => {
  if (paused) return t('discover.filters.pausedValue');
  if (kind === 'locked') return t(input.lock === 'show' ? 'discover.filters.showYoursFirst' : 'discover.filters.addYoursFirst');
  return input.summary ?? t('discover.filters.openToAll');
};

const hintOf = (kind: RowKind, lock: RowLock): string | undefined => {
  if (kind === 'gated') return t('discover.filters.premiumHint');
  if (kind === 'locked') return t(lock === 'show' ? 'discover.filters.showYoursHint' : 'discover.filters.addYoursHint');
  return undefined;
};

const TEST_ID_PREFIX: Record<RowKind, string> = {
  normal: 'filter-open',
  locked: 'filter-locked',
  gated: 'filter-premium',
};

/** The label a screen reader reads: "Smoking: Never, Dealbreaker". */
export function spokenLabel(name: string, state: RowState): string {
  const base = `${name}: ${state.spoken}`;
  return state.showDealbreaker ? `${base}, ${t('discover.filters.dealbreaker')}` : base;
}

export function rowState(input: RowInput): RowState {
  const kind = kindOf(input);
  const paused = input.premium === 'paused';
  const valueText = valueTextOf(kind, paused, input);
  return {
    kind,
    paused,
    set: kind === 'gated' ? paused : input.summary !== null,
    valueText,
    spoken: kind === 'gated' && !paused ? t('discover.filters.premiumChip') : valueText,
    showDealbreaker: input.dealbreaker && kind !== 'gated',
    testID: `${TEST_ID_PREFIX[kind]}-${input.prefKey}`,
    hint: hintOf(kind, input.lock),
  };
}
