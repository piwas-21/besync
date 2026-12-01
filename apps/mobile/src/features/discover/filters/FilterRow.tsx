import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { filterIcon, filterName } from './filterFields';
import type { PrefKey } from './types';

/** Every row is at least this tall (spec: 56 pt) and its touch areas are at least 44 pt. */
export const ROW_MIN_HEIGHT = 56;

/** A Premium row for someone without Premium: `locked` has nothing saved, `paused` keeps a saved value. */
export type PremiumState = 'locked' | 'paused';

interface Props {
  prefKey: PrefKey;
  /** The value ("Never, Sometimes"); null reads "Open to all". */
  summary: string | null;
  dealbreaker: boolean;
  /** The person has not answered this field on their own profile ('add'), or hides it ('show'): the row links to the editor. */
  lock: 'add' | 'show' | null;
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

/**
 * One preference: a literal icon, a noun label and the value in muted text on the right. A set row
 * shows an × to clear it. A preference the person never answered themselves says "Add yours first".
 * A Premium preference without Premium shows a lock and a "Premium" chip (a saved value reads
 * "Paused · back with Premium" and keeps its ×); a tap opens the explainer.
 */
export function FilterRow({
  prefKey,
  summary,
  dealbreaker,
  lock,
  premium = null,
  onOpen,
  onClear,
  onAddYours,
  onOpenPremium,
}: Props) {
  const { colors, space } = useTheme();
  const name = filterName(prefKey);
  const paused = premium === 'paused';
  const gated = premium !== null;
  const set = gated ? paused : summary !== null;
  const showLocked = !gated && lock !== null && !set;
  let valueText = summary ?? t('discover.filters.openToAll');
  if (paused) valueText = t('discover.filters.pausedValue');
  else if (showLocked) valueText = t(lock === 'show' ? 'discover.filters.showYoursFirst' : 'discover.filters.addYoursFirst');
  const showDealbreaker = dealbreaker && !gated;
  let testID = `filter-open-${prefKey}`;
  if (gated) testID = `filter-premium-${prefKey}`;
  else if (showLocked) testID = `filter-locked-${prefKey}`;
  let hint: string | undefined;
  if (gated) hint = t('discover.filters.premiumHint');
  else if (showLocked) hint = t(lock === 'show' ? 'discover.filters.showYoursHint' : 'discover.filters.addYoursHint');
  let onPress = onOpen;
  if (gated) onPress = onOpenPremium ?? onOpen;
  else if (showLocked) onPress = onAddYours;
  const spoken = gated && !paused ? t('discover.filters.premiumChip') : valueText;

  return (
    <View
      testID={`filter-row-${prefKey}`}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: ROW_MIN_HEIGHT }}
    >
      <PressableScale
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${name}: ${spoken}${showDealbreaker ? `, ${t('discover.filters.dealbreaker')}` : ''}`}
        accessibilityHint={hint}
        onPress={onPress}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: ROW_MIN_HEIGHT }}
      >
        <Icon name={filterIcon(prefKey)} size={20} />
        <View style={{ flex: 1 }}>
          <Text variant="body">{name}</Text>
          {showDealbreaker ? (
            <Text variant="caption" color="textSecondary" testID={`filter-dealbreaker-${prefKey}`}>
              {t('discover.filters.dealbreaker')}
            </Text>
          ) : null}
        </View>
        {showLocked || gated ? <Icon name="lock" size={16} color="textSecondary" /> : null}
        {gated && !paused ? (
          <PremiumChip />
        ) : (
          <Text
            variant="callout"
            color={set ? 'text' : 'textSecondary'}
            numberOfLines={paused ? 2 : 1}
            testID={`filter-value-${prefKey}`}
            style={{ flexShrink: 1, maxWidth: '50%', textAlign: 'right' }}
          >
            {valueText}
          </Text>
        )}
        {set ? null : <Icon name="chevronRight" size={16} color="textSecondary" />}
      </PressableScale>
      {set ? (
        <PressableScale
          testID={`filter-clear-${prefKey}`}
          accessibilityRole="button"
          accessibilityLabel={t('discover.filters.clearA11y', { name })}
          onPress={onClear}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={20} />
        </PressableScale>
      ) : null}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: colors.border }}
      />
    </View>
  );
}
