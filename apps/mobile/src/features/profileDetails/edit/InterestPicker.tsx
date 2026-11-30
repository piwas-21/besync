// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { PressableScale, Text, useTheme } from '../../../design';
import { minTouchTarget } from '../../../design/tokens/layout';
import { t } from '../../../i18n';
import { interestCategoryLabel, interestEmoji, interestLabel } from '../labels';
import type { InterestOption } from '../types';
import { PickerCount } from './PickerCount';

interface Props {
  options: readonly InterestOption[];
  selected: readonly string[];
  max: number;
  onToggle: (key: string) => void;
}

/** Categories in the order the server lists them, each with its interests. */
function groupByCategory(options: readonly InterestOption[]): { category: string; keys: string[] }[] {
  const groups: { category: string; keys: string[] }[] = [];
  for (const option of options) {
    const group = groups.find((g) => g.category === option.category);
    if (group) group.keys.push(option.key);
    else groups.push({ category: option.category, keys: [option.key] });
  }
  return groups;
}

/**
 * Selected keys the current list does not know (bundled fallback vs newer server) still count
 * toward the limit, so they are shown, under their own fallback group, to stay removable.
 */
function withUnknownSelected(options: readonly InterestOption[], selected: readonly string[]): InterestOption[] {
  const unknown = selected.filter((key) => !options.some((o) => o.key === key));
  return [...options, ...unknown.map((key) => ({ key, category: 'other' }))];
}

/** Interests grouped by category, with emoji. Past the limit the unselected ones are disabled and the count says why. */
export function InterestPicker({ options, selected, max, onToggle }: Props) {
  const { space } = useTheme();
  const full = selected.length >= max;
  return (
    <View>
      {groupByCategory(withUnknownSelected(options, selected)).map((group) => (
        <View key={group.category} style={{ marginBottom: space.md }}>
          <Text variant="caption" color="textSecondary" accessibilityRole="header">
            {interestCategoryLabel(group.category)}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs }}>
            {group.keys.map((key) => (
              <InterestChip
                key={key}
                interest={key}
                selected={selected.includes(key)}
                disabled={full && !selected.includes(key)}
                onPress={() => onToggle(key)}
              />
            ))}
          </View>
        </View>
      ))}
      <PickerCount count={selected.length} max={max} />
    </View>
  );
}

interface ChipProps {
  interest: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}

function InterestChip({ interest, selected, disabled, onPress }: ChipProps) {
  const { colors, radius, space } = useTheme();
  const emoji = interestEmoji(interest);
  const label = interestLabel(interest);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={disabled ? t('detailsEdit.limit.disabledHint') : undefined}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      haptic="selection"
      onPress={onPress}
      style={{
        minHeight: minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xxs,
        paddingHorizontal: space.md,
        borderRadius: radius.full,
        borderWidth: 1.5,
        opacity: disabled ? 0.5 : 1,
        backgroundColor: selected ? colors.primarySoft : colors.surface,
        borderColor: selected ? colors.primary : colors.border,
      }}
    >
      {emoji ? (
        <Text variant="callout" accessibilityElementsHidden importantForAccessibility="no">
          {emoji}
        </Text>
      ) : null}
      <Text variant="callout" color={selected ? 'onPrimarySoft' : 'text'}>
        {label}
      </Text>
    </PressableScale>
  );
}
