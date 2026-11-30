// design: tokens-only
/**
 * Intention Step: "What brings you to BeSync?" Declared early, so people who want the same find
 * each other. Required.
 */

import React, { useState } from 'react';
import { View } from 'react-native';
import { StepProps } from './types';
import { StepActions, StepLayout } from './StepLayout';
import { OptionCard } from './OptionCard';
import { useTheme } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import { INTENTION_OPTIONS, type DatingMode } from '../../../constants/intentionBadge';

const labelKey = (mode: DatingMode): TranslationKey => `onboarding.intention.${mode}.label`;
const descriptionKey = (mode: DatingMode): TranslationKey => `onboarding.intention.${mode}.description`;

export const IntentionStep: React.FC<StepProps> = ({ data, onNext, onBack }) => {
  const { space } = useTheme();
  const [selected, setSelected] = useState(data.datingMode);

  const handleContinue = () => {
    if (selected) onNext({ datingMode: selected });
  };

  return (
    <StepLayout
      icon="intention"
      title={t('onboarding.intention.title')}
      hint={t('onboarding.intention.hint')}
      actions={<StepActions onContinue={handleContinue} continueDisabled={!selected} onBack={onBack} />}
    >
      <View accessibilityRole="radiogroup" style={{ gap: space.sm }}>
        {INTENTION_OPTIONS.map((option) => (
          <OptionCard
            key={option.value}
            label={t(labelKey(option.value))}
            description={t(descriptionKey(option.value))}
            selected={selected === option.value}
            onPress={() => setSelected(option.value)}
          />
        ))}
      </View>
    </StepLayout>
  );
};
