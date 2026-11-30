import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, PressableScale, SegmentedControl, Sheet, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { useProfileOptions } from '../../profileDetails/useProfileOptions';
import { AdvancedFilters } from './AdvancedFilters';
import { filterQuestion } from './filterFields';
import { FilterBody } from './FilterBody';
import { Section, SwitchRow } from './FilterParts';
import { isFromVault } from './model';
import type { FilterDraft, FilterView } from './types';

interface Props {
  visible: boolean;
  /** The filters in effect: the sheet opens on these. */
  view: FilterView;
  /** The person has overrides of their own, so Reset has something to undo. */
  canReset: boolean;
  onClose: () => void;
  onApply: (draft: FilterDraft) => void;
  onReset: () => void;
}

type Tab = 'basic' | 'advanced';

/**
 * The Discover filter sheet: Basic (age, distance, what they look for, verified only) and
 * Advanced (every other filter, added one by one). Each range or list can be made flexible.
 * All free.
 */
export function DiscoverFilterSheet({ visible, view, canReset, onClose, onApply, onReset }: Props) {
  const { space } = useTheme();
  const options = useProfileOptions();
  const [draft, setDraft] = useState<FilterDraft>(view.draft);
  const [tab, setTab] = useState<Tab>('basic');
  const [explainVerified, setExplainVerified] = useState(false);

  // Each opening starts from the filters in effect.
  useEffect(() => {
    if (visible) {
      setDraft(view.draft);
      setTab('basic');
      setExplainVerified(false);
    }
  }, [visible]);

  /** The Vault marker goes away once the person changes that filter: it is theirs now. */
  const vaultMark = (keys: readonly (keyof FilterDraft)[]) =>
    keys.some((key) => isFromVault(view, key)) &&
    keys.every((key) => JSON.stringify(draft[key]) === JSON.stringify(view.draft[key]));

  const body = (filter: Parameters<typeof FilterBody>[0]['filter']) => (
    <FilterBody
      filter={filter}
      draft={draft}
      setDraft={setDraft}
      options={options}
      distanceUnavailable={view.distanceUnavailable}
    />
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('discover.filters.title')}
      closeLabel={t('common.close')}
      testID="discover-filter-sheet"
    >
      <SegmentedControl
        accessibilityLabel={t('discover.filters.tabs.a11y')}
        value={tab}
        onChange={(id) => setTab(id as Tab)}
        segments={[
          { id: 'basic', label: t('discover.filters.tab.basic'), testID: 'filter-tab-basic' },
          { id: 'advanced', label: t('discover.filters.tab.advanced'), testID: 'filter-tab-advanced' },
        ]}
      />

      {tab === 'basic' ? (
        <View>
          <Section title={filterQuestion('age')} fromVault={vaultMark(['minAge', 'maxAge'])}>
            {body('age')}
          </Section>
          <Section title={filterQuestion('distance')}>{body('distance')}</Section>
          <Section title={filterQuestion('intentions')} fromVault={vaultMark(['intentions'])}>
            {body('intentions')}
          </Section>
          <View style={{ marginTop: space.lg }}>
            <SwitchRow
              testID="filter-verified"
              label={t('discover.filters.verified')}
              value={draft.verifiedOnly}
              onChange={(value) => setDraft((p) => ({ ...p, verifiedOnly: value }))}
            />
            <PressableScale
              testID="filter-verified-what"
              accessibilityRole="button"
              accessibilityLabel={t('discover.filters.verifiedWhat')}
              accessibilityState={{ expanded: explainVerified }}
              onPress={() => setExplainVerified((open) => !open)}
              style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}
            >
              <Text variant="callout" color="primary">
                {t('discover.filters.verifiedWhat')}
              </Text>
            </PressableScale>
            {explainVerified ? (
              <Text variant="callout" color="textSecondary" testID="filter-verified-explain">
                {t('discover.filters.verifiedExplain')}
              </Text>
            ) : null}
          </View>
        </View>
      ) : (
        <AdvancedFilters
          draft={draft}
          setDraft={setDraft}
          options={options}
          vaultKeys={vaultMark(['smoking']) ? ['smoking'] : []}
        />
      )}

      <Text variant="caption" color="textSecondary" style={{ marginTop: space.lg }}>
        {t('discover.filters.anyHint')}
      </Text>

      <View style={{ marginTop: space.lg }}>
        <Button label={t('discover.filters.apply')} testID="filter-apply" onPress={() => onApply(draft)} />
      </View>
      {canReset ? (
        <View style={{ marginTop: space.xs, alignItems: 'center' }}>
          <Button
            label={t('discover.filters.reset')}
            accessibilityHint={t('discover.filters.resetHint')}
            testID="filter-reset"
            variant="quiet"
            size="sm"
            onPress={onReset}
          />
        </View>
      ) : null}
    </Sheet>
  );
}
