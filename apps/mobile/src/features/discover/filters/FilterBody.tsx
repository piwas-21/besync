import React from 'react';
import { View } from 'react-native';
import { Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import type { ProfileOptions } from '../../profileDetails/types';
import { listChoices } from './filterFields';
import { ChipGroup, SwitchRow } from './FilterParts';
import { isFilterSet, moveAge, moveHeight, toggleFlexible, toggleValue } from './model';
import { RangeSlider } from './RangeSlider';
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

/** The summary line of a range ("25 to 40", "No limit", "Any height"). */
export function rangeSummary(key: 'age' | 'distance' | 'height', d: FilterDraft): string {
  if (key === 'age') return t('discover.filters.ageRange', { min: d.minAge, max: d.maxAge });
  if (key === 'distance') {
    return d.maxDistanceKm >= DISTANCE_MAX
      ? t('discover.filters.noLimit')
      : t('discover.filters.distanceKm', { km: d.maxDistanceKm });
  }
  const open = { min: d.minHeightCm <= HEIGHT_MIN, max: d.maxHeightCm >= HEIGHT_MAX };
  if (open.min && open.max) return t('discover.filters.heightAny');
  if (open.max) return t('discover.filters.heightFrom', { min: d.minHeightCm });
  if (open.min) return t('discover.filters.heightUpTo', { max: d.maxHeightCm });
  return t('discover.filters.heightRange', { min: d.minHeightCm, max: d.maxHeightCm });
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

  const summary = rangeSummary(filter, draft);
  const label = (
    <Text variant="callout" color="textSecondary" testID={`filter-${filter}-label`}>
      {summary}
    </Text>
  );

  if (filter === 'age') {
    return (
      <View>
        {label}
        <RangeSlider
          testID="filter-age"
          min={AGE_MIN}
          max={AGE_MAX}
          low={draft.minAge}
          high={draft.maxAge}
          lowLabel={t('discover.filters.ageMin')}
          highLabel={t('discover.filters.ageMax')}
          valueText={(n) => t('discover.filters.ageYears', { count: n })}
          onChange={(bound, value) => setDraft((p) => moveAge(p, bound, value))}
        />
        {flexibleSwitch}
      </View>
    );
  }
  if (filter === 'distance') {
    return (
      <View>
        {label}
        <RangeSlider
          testID="filter-distance"
          singleThumb
          min={DISTANCE_MIN}
          max={DISTANCE_MAX}
          low={DISTANCE_MIN}
          high={draft.maxDistanceKm}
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
      {label}
      <RangeSlider
        testID="filter-height"
        min={HEIGHT_MIN}
        max={HEIGHT_MAX}
        low={draft.minHeightCm}
        high={draft.maxHeightCm}
        lowLabel={t('discover.filters.heightMin')}
        highLabel={t('discover.filters.heightMax')}
        valueText={(n) => t('discover.filters.heightCm', { cm: n })}
        onChange={(bound, value) => setDraft((p) => moveHeight(p, bound, value))}
      />
      {flexibleSwitch}
    </View>
  );
}
