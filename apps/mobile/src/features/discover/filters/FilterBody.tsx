import React, { useState } from 'react';
import { View } from 'react-native';
import { RangeSlider, SegmentedControl, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import type { ProfileOptions } from '../../profileDetails/types';
import { listChoices } from './filterFields';
import { defaultHeightUnit, formatHeightValue, type HeightUnit } from './heightUnits';
import { ageHeading, distanceHeading, heightHeading } from './rangeLabels';
import { ChipGroup, SwitchRow } from './FilterParts';
import { isFilterSet, moveAge, moveHeight, toggleFlexible, toggleValue } from './model';
import {
  AGE_MAX,
  AGE_MIN,
  DISTANCE_MAX,
  DISTANCE_MIN,
  HEIGHT_MAX,
  HEIGHT_MIN,
  LIST_KEYS,
  type FilterDraft,
  type FlexibleKey,
  type ListKey,
} from './types';

interface Props {
  filter: FlexibleKey;
  draft: FilterDraft;
  setDraft: (update: (previous: FilterDraft) => FilterDraft) => void;
  options: ProfileOptions;
  distanceUnavailable: boolean;
}

const isListKey = (key: FlexibleKey): key is ListKey => (LIST_KEYS as readonly string[]).includes(key);

/** The summary of a range ("25–34", "Up to 40 km", "No limit", "Any height"), also shown on a set advanced row. */
export function rangeSummary(key: 'age' | 'distance' | 'height', d: FilterDraft, unit: HeightUnit = defaultHeightUnit()): string {
  if (key === 'age') return ageHeading(d);
  if (key === 'distance') return distanceHeading(d.maxDistanceKm);
  return heightHeading(d, unit);
}

interface HeightRangeProps {
  draft: FilterDraft;
  setDraft: Props['setDraft'];
}

/** The height range with its cm / ft switch (the device's measurement system decides the first unit). */
function HeightRange({ draft, setDraft }: HeightRangeProps) {
  const [unit, setUnit] = useState<HeightUnit>(defaultHeightUnit);
  const spoken = (cm: number) => formatHeightValue(cm, unit);
  return (
    <RangeSlider
      testID="filter-height"
      min={HEIGHT_MIN}
      max={HEIGHT_MAX}
      low={draft.minHeightCm}
      high={draft.maxHeightCm}
      heading={heightHeading(draft, unit)}
      headingAccessory={
        <View style={{ width: 96 }}>
          <SegmentedControl
            size="sm"
            testID="filter-height-unit"
            accessibilityLabel={t('discover.filters.heightUnit.a11y')}
            value={unit}
            onChange={(id) => setUnit(id as HeightUnit)}
            segments={[
              { id: 'cm', label: t('discover.filters.heightUnit.cm'), testID: 'filter-height-unit-cm' },
              { id: 'ft', label: t('discover.filters.heightUnit.ft'), testID: 'filter-height-unit-ft' },
            ]}
          />
        </View>
      }
      lowLabel={t('discover.filters.heightMin')}
      highLabel={t('discover.filters.heightMax')}
      valueText={spoken}
      onChange={(bound, value) => setDraft((p) => moveHeight(p, bound, value))}
    />
  );
}

/** The control of one filter: a range slider or the choices, plus its "flexible" switch once it is set. */
export function FilterBody({ filter, draft, setDraft, options, distanceUnavailable }: Props) {
  const { space } = useTheme();
  const flexible = draft.flexible.includes(filter);
  const set = isFilterSet(draft, filter);

  const flexibleSwitch = set ? (
    <SwitchRow
      testID={`filter-flexible-${filter}`}
      label={t(isListKey(filter) ? 'discover.filters.flexible.list' : 'discover.filters.flexible.range')}
      hint={t('discover.filters.flexible.hint')}
      value={flexible}
      onChange={() => setDraft((p) => ({ ...p, flexible: toggleFlexible(p.flexible, filter) }))}
    />
  ) : null;

  if (isListKey(filter)) {
    const choices = listChoices(filter, options);
    return (
      <View>
        <ChipGroup
          group={filter}
          values={choices.values}
          selected={draft[filter]}
          label={choices.label}
          onToggle={(value) => setDraft((p) => ({ ...p, [filter]: toggleValue(p[filter], value) }))}
        />
        {flexibleSwitch}
      </View>
    );
  }

  if (filter === 'age') {
    return (
      <View>
        <RangeSlider
          testID="filter-age"
          min={AGE_MIN}
          max={AGE_MAX}
          low={draft.minAge}
          high={draft.maxAge}
          heading={ageHeading(draft)}
          lowLabel={t('discover.filters.ageMin')}
          highLabel={t('discover.filters.ageMax')}
          valueText={(n) => t(n >= AGE_MAX ? 'discover.filters.ageYearsOpen' : 'discover.filters.ageYears', { count: n })}
          onChange={(bound, value) => setDraft((p) => moveAge(p, bound, value))}
        />
        {flexibleSwitch}
      </View>
    );
  }
  if (filter === 'distance') {
    return (
      <View>
        <RangeSlider
          testID="filter-distance"
          singleThumb
          min={DISTANCE_MIN}
          max={DISTANCE_MAX}
          low={DISTANCE_MIN}
          high={draft.maxDistanceKm}
          heading={distanceHeading(draft.maxDistanceKm)}
          lowLabel={t('discover.filters.distance')}
          highLabel={t('discover.filters.distance')}
          valueText={(n) => (n >= DISTANCE_MAX ? t('discover.filters.noLimit') : t('discover.filters.distanceKm', { km: n }))}
          disabled={distanceUnavailable}
          onChange={(_bound, value) => setDraft((p) => ({ ...p, maxDistanceKm: value }))}
        />
        {distanceUnavailable ? (
          <Text
            variant="caption"
            color="textSecondary"
            style={{ marginTop: space.xs }}
            testID="filter-distance-hint"
          >
            {t('discover.filters.distanceUnavailable')}
          </Text>
        ) : (
          flexibleSwitch
        )}
      </View>
    );
  }
  return (
    <View>
      <HeightRange draft={draft} setDraft={setDraft} />
      {flexibleSwitch}
    </View>
  );
}
