// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Chip, Text, useTheme } from '../../../design';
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
export function InterestPicker({ options, selected, max, onToggle }: Readonly<Props>) {
  const { space } = useTheme();
  const full = selected.length >= max;
  return (
    <View>
      {groupByCategory(withUnknownSelected(options, selected)).map((group) => (
        <View key={group.category} style={{ marginBottom: space.md }}>
          <Text variant="caption" color="textSecondary" accessibilityRole="header">
            {interestCategoryLabel(group.category)}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm, marginTop: space.xs }}>
            {group.keys.map((key) => (
              <Chip
                key={key}
                label={interestLabel(key)}
                emoji={interestEmoji(key)}
                accessibilityHint={full && !selected.includes(key) ? t('detailsEdit.limit.disabledHint') : undefined}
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
