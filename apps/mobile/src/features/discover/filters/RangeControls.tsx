import React, { useState } from 'react';
import { View } from 'react-native';
import { RangeSlider, SegmentedControl, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { defaultHeightUnit, formatHeightValue, type HeightUnit } from './heightUnits';
import { moveAge, moveHeight } from './model';
import { ageHeading, distanceHeading, heightHeading } from './rangeLabels';
import {
  AGE_MAX,
  AGE_MIN,
  DISTANCE_MAX,
  DISTANCE_MIN,
  HEIGHT_MAX,
  HEIGHT_MIN,
  type FilterDraft,
} from './types';

interface Props {
  draft: FilterDraft;
  setDraft: (update: (previous: FilterDraft) => FilterDraft) => void;
}

/** Age: 18 to 80+, the live value above the track. */
export function AgeRange({ draft, setDraft }: Readonly<Props>) {
  return (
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
  );
}

/** Distance: 1 to 100+ km (100+ reads "No limit"). Disabled without a known position. */
export function DistanceRange({
  draft,
  setDraft,
  unavailable,
}: Props & { unavailable: boolean }) {
  const { space } = useTheme();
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
        disabled={unavailable}
        onChange={(_bound, value) => setDraft((p) => ({ ...p, maxDistanceKm: value }))}
      />
      {unavailable ? (
        <Text variant="caption" color="textSecondary" style={{ marginTop: space.xs }} testID="filter-distance-hint">
          {t('discover.filters.distanceUnavailable')}
        </Text>
      ) : null}
    </View>
  );
}

/** Height with its cm / ft switch (the device's measurement system decides the first unit). */
export function HeightRange({ draft, setDraft }: Readonly<Props>) {
  const [unit, setUnit] = useState<HeightUnit>(defaultHeightUnit);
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
      valueText={(cm) => formatHeightValue(cm, unit)}
      onChange={(bound, value) => setDraft((p) => moveHeight(p, bound, value))}
    />
  );
}
