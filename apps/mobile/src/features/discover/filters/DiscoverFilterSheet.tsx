import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Slider from '@react-native-community/slider';
import { INTENTION_OPTIONS } from '../../../constants/intentionBadge';
import { Button, Chip, Sheet, Text, useTheme } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import { fieldLabel, languageLabel, optionLabel } from '../../profileDetails/labels';
import { useProfileOptions } from '../../profileDetails/useProfileOptions';
import { isFromVault, moveAge, toggleValue } from './model';
import { LIST_LIMITS } from './storage';
import {
  AGE_MAX,
  AGE_MIN,
  DISTANCE_MAX,
  DISTANCE_MIN,
  type FilterDraft,
  type FilterView,
  type ListKey,
} from './types';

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

interface SectionProps {
  title: string;
  fromVault: boolean;
  children: React.ReactNode;
}

function Section({ title, fromVault, children }: SectionProps) {
  const { space } = useTheme();
  return (
    <View style={{ marginTop: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text variant="headline" accessibilityRole="header">
          {title}
        </Text>
        {fromVault ? (
          <Text variant="caption" color="textSecondary" testID="filter-vault-marker">
            {t('discover.filters.vault')}
          </Text>
        ) : null}
      </View>
      <View style={{ marginTop: space.xs }}>{children}</View>
    </View>
  );
}

interface ChipGroupProps {
  group: ListKey;
  values: readonly string[];
  selected: readonly string[];
  label: (value: string) => string;
  onToggle: (value: string) => void;
}

function ChipGroup({ group, values, selected, label, onToggle }: ChipGroupProps) {
  const { space } = useTheme();
  const full = selected.length >= LIST_LIMITS[group];
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {values.map((value) => (
          <Chip
            key={value}
            label={label(value)}
            selected={selected.includes(value)}
            disabled={!selected.includes(value) && full}
            onPress={() => onToggle(value)}
            testID={`filter-chip-${group}-${value}`}
          />
        ))}
      </View>
      {full ? (
        <Text variant="caption" color="textSecondary" style={{ marginTop: space.xs }} testID={`filter-limit-${group}`}>
          {t('discover.filters.limit', { max: LIST_LIMITS[group] })}
        </Text>
      ) : null}
    </View>
  );
}

/** The Discover filter sheet: age, distance, intention, languages, family plans, smoking. All free. */
export function DiscoverFilterSheet({ visible, view, canReset, onClose, onApply, onReset }: Props) {
  const { colors, space } = useTheme();
  const options = useProfileOptions();
  const [draft, setDraft] = useState<FilterDraft>(view.draft);

  // Each opening starts from the filters in effect.
  useEffect(() => {
    if (visible) setDraft(view.draft);
  }, [visible]);

  const toggle = (key: ListKey) => (value: string) =>
    setDraft((previous) => ({ ...previous, [key]: toggleValue(previous[key], value) }));

  /** The Vault marker goes away once the person changes that filter: it is theirs now. */
  const vaultMark = (keys: readonly (keyof FilterDraft)[]) =>
    keys.some((key) => isFromVault(view, key)) &&
    keys.every((key) => JSON.stringify(draft[key]) === JSON.stringify(view.draft[key]));

  const distanceLabel =
    draft.maxDistanceKm >= DISTANCE_MAX
      ? t('discover.filters.noLimit')
      : t('discover.filters.distanceKm', { km: draft.maxDistanceKm });

  return (
    <Sheet visible={visible} onClose={onClose} title={t('discover.filters.title')} closeLabel={t('common.close')} testID="discover-filter-sheet">
      <Section title={t('discover.filters.age')} fromVault={vaultMark(['minAge', 'maxAge'])}>
        <Text variant="callout" color="textSecondary" testID="filter-age-label">
          {t('discover.filters.ageRange', { min: draft.minAge, max: draft.maxAge })}
        </Text>
        <Slider
          testID="filter-age-min"
          accessibilityLabel={t('discover.filters.ageMin')}
          minimumValue={AGE_MIN}
          maximumValue={AGE_MAX}
          step={1}
          value={draft.minAge}
          onValueChange={(v: number) => setDraft((p) => moveAge(p, 'minAge', v))}
          minimumTrackTintColor={colors.primary}
          thumbTintColor={colors.primary}
        />
        <Slider
          testID="filter-age-max"
          accessibilityLabel={t('discover.filters.ageMax')}
          minimumValue={AGE_MIN}
          maximumValue={AGE_MAX}
          step={1}
          value={draft.maxAge}
          onValueChange={(v: number) => setDraft((p) => moveAge(p, 'maxAge', v))}
          minimumTrackTintColor={colors.primary}
          thumbTintColor={colors.primary}
        />
      </Section>

      <Section title={t('discover.filters.distance')} fromVault={false}>
        <Text variant="callout" color="textSecondary" testID="filter-distance-label">
          {distanceLabel}
        </Text>
        <Slider
          testID="filter-distance"
          accessibilityLabel={t('discover.filters.distance')}
          minimumValue={DISTANCE_MIN}
          maximumValue={DISTANCE_MAX}
          step={1}
          value={draft.maxDistanceKm}
          disabled={view.distanceUnavailable}
          onValueChange={(v: number) => setDraft((p) => ({ ...p, maxDistanceKm: Math.round(v) }))}
          minimumTrackTintColor={colors.primary}
          thumbTintColor={colors.primary}
        />
        {view.distanceUnavailable ? (
          <Text variant="caption" color="textSecondary" testID="filter-distance-hint">
            {t('discover.filters.distanceUnavailable')}
          </Text>
        ) : null}
      </Section>

      <Section title={t('discover.filters.intentions')} fromVault={vaultMark(['intentions'])}>
        <ChipGroup
          group="intentions"
          values={INTENTION_OPTIONS.map((o) => o.value)}
          selected={draft.intentions}
          label={(value) => t(`onboarding.intention.${value}.label` as TranslationKey)}
          onToggle={toggle('intentions')}
        />
      </Section>

      <Section title={fieldLabel('languages')} fromVault={false}>
        <ChipGroup
          group="languages"
          values={options.languages}
          selected={draft.languages}
          label={languageLabel}
          onToggle={toggle('languages')}
        />
      </Section>

      <Section title={fieldLabel('kidsWants')} fromVault={false}>
        <ChipGroup
          group="familyPlans"
          values={options.enums.kidsWants}
          selected={draft.familyPlans}
          label={(value) => optionLabel('kidsWants', value)}
          onToggle={toggle('familyPlans')}
        />
      </Section>

      <Section title={fieldLabel('smoking')} fromVault={vaultMark(['smoking'])}>
        <ChipGroup
          group="smoking"
          values={options.enums.smoking}
          selected={draft.smoking}
          label={(value) => optionLabel('smoking', value)}
          onToggle={toggle('smoking')}
        />
      </Section>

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
