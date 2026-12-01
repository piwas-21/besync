// design: tokens-only
/**
 * Height step: "How tall are you?" The profile editor's snapping wheel with a cm / ft switch (the
 * device's measurement system decides which one opens first). What the wheel shows is what is saved,
 * and it is read out above the wheel, so the starting value is never a silent guess.
 */

import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { SegmentedControl, Text, useTheme, useToast } from '../../../design';
import { t } from '../../../i18n';
import { DEFAULT_HEIGHT_CM } from '../../../features/onboarding/model';
import { HeightWheel } from '../../../features/editProfile/height/HeightWheel';
import { buildHeightScale } from '../../../features/editProfile/height/heightScale';
import { defaultHeightUnit, formatHeightValue, type HeightUnit } from '../../../features/discover/filters/heightUnits';
import { useProfileOptions } from '../../../features/profileDetails/useProfileOptions';
import { saveBasics } from '../../../features/onboarding/syncProfile';
import { StepActions, StepLayout } from './StepLayout';
import type { StepProps } from './types';

export const HeightStep: React.FC<StepProps> = ({ draft, patch, onNext }) => {
  const { space } = useTheme();
  const toast = useToast();
  const { limits } = useProfileOptions();
  const range = limits.heightCm;
  const [unit, setUnit] = useState<HeightUnit>(defaultHeightUnit);
  const [saving, setSaving] = useState(false);
  const stops = useMemo(() => buildHeightScale(unit, range.min, range.max), [unit, range.min, range.max]);
  const cm = draft.heightCm ?? DEFAULT_HEIGHT_CM;

  const handleContinue = async () => {
    const next = { ...draft, heightCm: cm };
    patch({ heightCm: cm });
    setSaving(true);
    try {
      await saveBasics(next);
      onNext();
    } catch {
      toast.show({ message: t('onboarding.saveFailed'), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <StepLayout
      icon="height"
      title={t('onboarding.height.title')}
      hint={t('onboarding.height.hint')}
      actions={<StepActions onContinue={() => void handleContinue()} loading={saving} />}
    >
      <View style={{ gap: space.md }}>
        <SegmentedControl
          testID="height-units"
          size="sm"
          accessibilityLabel={t('editorV3.height.units')}
          segments={[
            { id: 'cm', label: t('editorV3.height.unitCm'), testID: 'height-unit-cm' },
            { id: 'ft', label: t('editorV3.height.unitFt'), testID: 'height-unit-ft' },
          ]}
          value={unit}
          onChange={(next) => setUnit(next as HeightUnit)}
        />
        <Text variant="title2" accessibilityLiveRegion="polite">
          {t('onboarding.height.value', { value: formatHeightValue(cm, unit) })}
        </Text>
        <HeightWheel stops={stops} unit={unit} valueCm={cm} onChange={(next) => patch({ heightCm: next })} />
      </View>
    </StepLayout>
  );
};
