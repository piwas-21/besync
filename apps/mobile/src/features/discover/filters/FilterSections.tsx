import React from 'react';
import { View } from 'react-native';
import { Icon, SegmentedControl, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { Section, SwitchRow } from './FilterParts';
import { AgeRange, DistanceRange } from './RangeControls';
import type { FilterDraft } from './types';

export type FilterTab = 'basic' | 'advanced';

type SetDraft = (update: (previous: FilterDraft) => FilterDraft) => void;

/** The Basic | Advanced control, with the number of Advanced filters that narrow the deck. */
export function FilterTabs({
  tab,
  onChange,
  advancedCount,
}: Readonly<{ tab: FilterTab; onChange: (tab: FilterTab) => void; advancedCount: number }>) {
  const { space } = useTheme();
  const advancedLabel =
    advancedCount > 0 ? t('discover.filters.tab.advancedCount', { count: advancedCount }) : t('discover.filters.tab.advanced');
  return (
    <View style={{ marginBottom: space.sm }}>
      <SegmentedControl
        testID="filter-tabs"
        accessibilityLabel={t('discover.filters.tab.a11y')}
        value={tab}
        onChange={(id) => onChange(id === 'advanced' ? 'advanced' : 'basic')}
        segments={[
          { id: 'basic', label: t('discover.filters.tab.basic'), testID: 'filter-tab-basic' },
          { id: 'advanced', label: advancedLabel, testID: 'filter-tab-advanced' },
        ]}
      />
    </View>
  );
}

/** The quiet "private" line, and (once) the line saying the Vault preferences moved in (T-222). */
export function FilterNotices({ showNotice }: Readonly<{ showNotice: boolean }>) {
  const { space } = useTheme();
  return (
    <>
      <View
        testID="filter-privacy"
        accessible
        accessibilityLabel={t('discover.filters.privacy')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}
      >
        <Icon name="lock" size={14} color="textSecondary" />
        <Text variant="caption" color="textSecondary" style={{ flexShrink: 1 }}>
          {t('discover.filters.privacy')}
        </Text>
      </View>
      {showNotice ? (
        <View
          testID="filter-moved-notice"
          accessible
          accessibilityLabel={t('discover.filters.moved')}
          style={{ marginTop: space.sm }}
        >
          <Text variant="caption" color="textSecondary">
            {t('discover.filters.moved')}
          </Text>
        </View>
      ) : null}
    </>
  );
}

/** Age, distance and "show others if I run out". */
export function BasicsSection({
  draft,
  setDraft,
  distanceUnavailable,
}: Readonly<{ draft: FilterDraft; setDraft: SetDraft; distanceUnavailable: boolean }>) {
  const { space } = useTheme();
  return (
    <Section title={t('discover.filters.section.basics')}>
      <Text variant="callout" color="textSecondary">
        {t('discover.filters.basicsHint')}
      </Text>
      <View style={{ marginTop: space.md }}>
        <Text variant="label" color="textSecondary" style={{ marginBottom: space.xxs }}>
          {t('discover.filters.name.age')}
        </Text>
        <AgeRange draft={draft} setDraft={setDraft} />
      </View>
      <View style={{ marginTop: space.md }}>
        <Text variant="label" color="textSecondary" style={{ marginBottom: space.xxs }}>
          {t('discover.filters.name.distance')}
        </Text>
        <DistanceRange draft={draft} setDraft={setDraft} unavailable={distanceUnavailable} />
      </View>
      <View style={{ marginTop: space.xs }}>
        <SwitchRow
          testID="filter-run-out"
          label={t('discover.filters.runOut')}
          value={draft.runOut}
          onChange={(value) => setDraft((p) => ({ ...p, runOut: value }))}
        />
        <Text variant="caption" color="textSecondary">
          {t('discover.filters.runOutHint')}
        </Text>
      </View>
    </Section>
  );
}
