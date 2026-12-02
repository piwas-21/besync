// design: tokens-only
/**
 * Intention step: "What brings you to BeSync?" Declared early, so people who want the same find
 * each other. Required.
 */

import React from 'react';
import { View } from 'react-native';
import { StepProps } from './types';
import { StepActions, StepLayout } from './StepLayout';
import { OptionCard } from './OptionCard';
import { useTheme } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import { INTENTION_OPTIONS, type DatingMode } from '../../../constants/intentionBadge';
import { isStepComplete } from '../../../features/onboarding/model';

const labelKey = (mode: DatingMode): TranslationKey => `onboarding.intention.${mode}.label`;
const descriptionKey = (mode: DatingMode): TranslationKey => `onboarding.intention.${mode}.description`;

export const IntentionStep: React.FC<StepProps> = ({ draft, patch, onNext }) => {
  const { space } = useTheme();
  return (
    <StepLayout
      icon="intention"
      title={t('onboarding.intention.title')}
      hint={t('onboarding.intention.hint')}
      actions={<StepActions onContinue={onNext} continueDisabled={!isStepComplete('intention', draft)} />}
    >
      <View accessibilityRole="radiogroup" style={{ gap: space.sm }}>
        {INTENTION_OPTIONS.map((option) => (
          <OptionCard
            key={option.value}
            label={t(labelKey(option.value))}
            description={t(descriptionKey(option.value))}
            selected={draft.datingMode === option.value}
            onPress={() => patch({ datingMode: option.value })}
          />
        ))}
      </View>
    </StepLayout>
  );
};
