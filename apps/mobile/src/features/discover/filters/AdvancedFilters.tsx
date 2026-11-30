import React, { useState } from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, minTouchTarget, useTheme } from '../../../design';
import { t } from '../../../i18n';
import type { ProfileOptions } from '../../profileDetails/types';
import { ADVANCED_KEYS, filterIcon, filterName, filterQuestion, listChoices, type AdvancedKey } from './filterFields';
import { FilterBody, rangeSummary } from './FilterBody';
import { clearFilter, isFilterSet } from './model';
import type { FilterDraft, ListKey } from './types';

interface Props {
  draft: FilterDraft;
  setDraft: (update: (previous: FilterDraft) => FilterDraft) => void;
  options: ProfileOptions;
  /** Keys that the Vault fills and the person has not touched (shown with a marker). */
  vaultKeys: readonly string[];
}

/** What a set filter shows next to its name. */
function valueSummary(key: AdvancedKey, draft: FilterDraft, options: ProfileOptions): string {
  if (key === 'height') return rangeSummary('height', draft);
  const choices = listChoices(key as ListKey, options);
  return draft[key as ListKey].map(choices.label).join(', ');
}

interface RowProps extends Props {
  filter: AdvancedKey;
  expanded: boolean;
  onToggle: () => void;
  onCollapse: () => void;
}

function AdvancedRow({ filter, draft, setDraft, options, vaultKeys, expanded, onToggle, onCollapse }: RowProps) {
  const { colors, radius, space } = useTheme();
  const set = isFilterSet(draft, filter);
  const name = filterName(filter);
  const card = {
    marginTop: space.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  } as const;
  const rowStyle = {
    minHeight: minTouchTarget + 8,
    paddingHorizontal: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  } as const;

  if (!set && !expanded) {
    return (
      <PressableScale
        testID={`filter-add-${filter}`}
        accessibilityRole="button"
        accessibilityLabel={t('discover.filters.addA11y', { name })}
        onPress={onToggle}
        style={[card, rowStyle]}
      >
        <Icon name={filterIcon(filter)} size={20} />
        <View style={{ flex: 1 }}>
          <Text variant="body">{name}</Text>
          <Text variant="caption" color="textSecondary">
            {t('discover.filters.add')}
          </Text>
        </View>
        <Icon name="plus" size={20} color="primary" />
      </PressableScale>
    );
  }

  const fromVault = vaultKeys.includes(filter);
  return (
    <View style={card} testID={`filter-row-${filter}`}>
      <View style={rowStyle}>
        <PressableScale
          testID={`filter-toggle-${filter}`}
          accessibilityRole="button"
          accessibilityLabel={set ? `${name}: ${valueSummary(filter, draft, options)}` : name}
          accessibilityState={{ expanded }}
          accessibilityHint={expanded ? t('discover.filters.collapseA11y', { name }) : undefined}
          onPress={onToggle}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: minTouchTarget }}
        >
          <Icon name={filterIcon(filter)} size={20} />
          <View style={{ flex: 1 }}>
            <Text variant="body">{name}</Text>
            {set ? (
              <Text variant="caption" color="textSecondary" numberOfLines={1} testID={`filter-value-${filter}`}>
                {valueSummary(filter, draft, options)}
              </Text>
            ) : null}
            {fromVault ? (
              <Text variant="caption" color="textSecondary" testID="filter-vault-marker">
                {t('discover.filters.vault')}
              </Text>
            ) : null}
          </View>
        </PressableScale>
        <PressableScale
          testID={`filter-clear-${filter}`}
          accessibilityRole="button"
          accessibilityLabel={t(set ? 'discover.filters.clearA11y' : 'discover.filters.collapseA11y', { name })}
          onPress={() => {
            setDraft((p) => clearFilter(p, filter));
            onCollapse();
          }}
          style={{ minWidth: minTouchTarget, minHeight: minTouchTarget, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={20} />
        </PressableScale>
      </View>
      {expanded ? (
        <View style={{ paddingHorizontal: space.sm, paddingBottom: space.sm }}>
          <Text variant="headline" accessibilityRole="header" style={{ marginBottom: space.xs }}>
            {filterQuestion(filter)}
          </Text>
          <FilterBody filter={filter} draft={draft} setDraft={setDraft} options={options} distanceUnavailable={false} />
        </View>
      ) : null}
    </View>
  );
}

/** The Advanced tab: every extra filter is an "Add this filter" row until it is set. */
export function AdvancedFilters(props: Props) {
  const [expanded, setExpanded] = useState<readonly AdvancedKey[]>([]);
  const toggle = (key: AdvancedKey) =>
    setExpanded((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));
  const collapse = (key: AdvancedKey) => setExpanded((list) => list.filter((k) => k !== key));
  return (
    <View testID="filter-advanced">
      {ADVANCED_KEYS.map((key) => (
        <AdvancedRow
          key={key}
          {...props}
          filter={key}
          expanded={expanded.includes(key)}
          onToggle={() => toggle(key)}
          onCollapse={() => collapse(key)}
        />
      ))}
    </View>
  );
}
