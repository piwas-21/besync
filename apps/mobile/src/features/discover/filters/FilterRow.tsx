import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { filterIcon, filterName } from './filterFields';
import { rowState, spokenLabel, type PremiumState, type RowLock, type RowState } from './rowState';
import type { PrefKey } from './types';

/** Every row is at least this tall (spec: 56 pt) and its touch areas are at least 44 pt. */
const ROW_MIN_HEIGHT = 56;

interface Props {
  prefKey: PrefKey;
  /** The value ("Never, Sometimes"); null reads "Open to all". */
  summary: string | null;
  dealbreaker: boolean;
  /** The person has not answered this field on their own profile ('add'), or hides it ('show'): the row links to the editor. */
  lock: RowLock;
  /** The filter comes with Premium and this person has none now (T-228): a quiet lock and chip, and a tap explains. */
  premium?: PremiumState | null;
  onOpen: () => void;
  onClear: () => void;
  onAddYours: () => void;
  onOpenPremium?: () => void;
}

/** The small "Premium" label of a locked row: palette tokens only, no gold, no glow. */
function PremiumChip() {
  const { colors, radius, space } = useTheme();
  return (
    <View
      testID="filter-premium-chip"
      style={{
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceMuted,
        borderRadius: radius.full,
        paddingHorizontal: space.xs,
        paddingVertical: 2,
      }}
    >
      <Text variant="caption" color="textSecondary">
        {t('discover.filters.premiumChip')}
      </Text>
    </View>
  );
}

/** The value on the right of a row, or the "Premium" chip of a locked Premium row. */
function RowValue({ prefKey, state }: Readonly<{ prefKey: PrefKey; state: RowState }>) {
  if (state.kind === 'gated' && !state.paused) return <PremiumChip />;
  return (
    <Text
      variant="callout"
      color={state.set ? 'text' : 'textSecondary'}
      numberOfLines={state.paused ? 2 : 1}
      testID={`filter-value-${prefKey}`}
      style={{ flexShrink: 1, maxWidth: '50%', textAlign: 'right' }}
    >
      {state.valueText}
    </Text>
  );
}

/** The × that clears a set row. */
function ClearMark({ prefKey, name, onClear }: Readonly<{ prefKey: PrefKey; name: string; onClear: () => void }>) {
  return (
    <PressableScale
      testID={`filter-clear-${prefKey}`}
      accessibilityRole="button"
      accessibilityLabel={t('discover.filters.clearA11y', { name })}
      onPress={onClear}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name="close" size={20} />
    </PressableScale>
  );
}

/** What a tap on the row does: Premium explainer, the profile editor, or the preference's own sheet. */
function pressFor(state: RowState, props: Props): () => void {
  if (state.kind === 'gated') return props.onOpenPremium ?? props.onOpen;
  return state.kind === 'locked' ? props.onAddYours : props.onOpen;
}

/**
 * One preference: a literal icon, a noun label and the value in muted text on the right. A set row
 * shows an × to clear it. A preference the person never answered themselves says "Add yours first".
 * A Premium preference without Premium shows a lock and a "Premium" chip (a saved value reads
 * "Paused · back with Premium" and keeps its ×); a tap opens the explainer.
 */
export function FilterRow(props: Readonly<Props>) {
  const { prefKey, onClear } = props;
  const { colors, space } = useTheme();
  const name = filterName(prefKey);
  const state = rowState({ ...props, premium: props.premium ?? null });

  return (
    <View
      testID={`filter-row-${prefKey}`}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: ROW_MIN_HEIGHT }}
    >
      <PressableScale
        testID={state.testID}
        accessibilityRole="button"
        accessibilityLabel={spokenLabel(name, state)}
        accessibilityHint={state.hint}
        onPress={pressFor(state, props)}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: ROW_MIN_HEIGHT }}
      >
        <Icon name={filterIcon(prefKey)} size={20} />
        <View style={{ flex: 1 }}>
          <Text variant="body">{name}</Text>
          {state.showDealbreaker ? (
            <Text variant="caption" color="textSecondary" testID={`filter-dealbreaker-${prefKey}`}>
              {t('discover.filters.dealbreaker')}
            </Text>
          ) : null}
        </View>
        {state.kind === 'normal' ? null : <Icon name="lock" size={16} color="textSecondary" />}
        <RowValue prefKey={prefKey} state={state} />
        {state.set ? null : <Icon name="chevronRight" size={16} color="textSecondary" />}
      </PressableScale>
      {state.set ? <ClearMark prefKey={prefKey} name={name} onClear={onClear} /> : null}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: colors.border }}
      />
    </View>
  );
}
