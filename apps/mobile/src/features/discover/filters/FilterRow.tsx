import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { filterIcon, filterName } from './filterFields';
import type { PrefKey } from './types';

/** Every row is at least this tall (spec: 56 pt) and its touch areas are at least 44 pt. */
export const ROW_MIN_HEIGHT = 56;

interface Props {
  prefKey: PrefKey;
  /** The value ("Never, Sometimes"); null reads "Open to all". */
  summary: string | null;
  dealbreaker: boolean;
  /** The value comes from the person's Vault and they have not changed it. */
  fromVault?: boolean;
  /** The person has not answered this field on their own profile ('add'), or hides it ('show'): the row links to the editor. */
  lock: 'add' | 'show' | null;
  onOpen: () => void;
  onClear: () => void;
  onAddYours: () => void;
}

/**
 * One preference: a literal icon, a noun label and the value in muted text on the right. A set row
 * shows an × to clear it. A preference the person never answered themselves says "Add yours first".
 */
export function FilterRow({ prefKey, summary, dealbreaker, fromVault = false, lock, onOpen, onClear, onAddYours }: Props) {
  const { colors, space } = useTheme();
  const name = filterName(prefKey);
  const set = summary !== null;
  const showLocked = lock !== null && !set;
  const valueText = showLocked ? t(lock === 'show' ? 'discover.filters.showYoursFirst' : 'discover.filters.addYoursFirst') : (summary ?? t('discover.filters.openToAll'));

  return (
    <View
      testID={`filter-row-${prefKey}`}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: ROW_MIN_HEIGHT }}
    >
      <PressableScale
        testID={showLocked ? `filter-locked-${prefKey}` : `filter-open-${prefKey}`}
        accessibilityRole="button"
        accessibilityLabel={`${name}: ${valueText}${dealbreaker ? `, ${t('discover.filters.dealbreaker')}` : ''}`}
        accessibilityHint={showLocked ? t(lock === 'show' ? 'discover.filters.showYoursHint' : 'discover.filters.addYoursHint') : undefined}
        onPress={showLocked ? onAddYours : onOpen}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: ROW_MIN_HEIGHT }}
      >
        <Icon name={filterIcon(prefKey)} size={20} />
        <View style={{ flex: 1 }}>
          <Text variant="body">{name}</Text>
          {fromVault ? (
            <Text variant="caption" color="textSecondary" testID="filter-vault-marker">
              {t('discover.filters.vault')}
            </Text>
          ) : null}
          {dealbreaker ? (
            <Text variant="caption" color="textSecondary" testID={`filter-dealbreaker-${prefKey}`}>
              {t('discover.filters.dealbreaker')}
            </Text>
          ) : null}
        </View>
        {showLocked ? <Icon name="lock" size={16} color="textSecondary" /> : null}
        <Text
          variant="callout"
          color={set ? 'text' : 'textSecondary'}
          numberOfLines={1}
          testID={`filter-value-${prefKey}`}
          style={{ flexShrink: 1, maxWidth: '50%', textAlign: 'right' }}
        >
          {valueText}
        </Text>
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
