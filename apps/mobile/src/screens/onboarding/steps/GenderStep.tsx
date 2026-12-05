// design: tokens-only
/**
 * Gender step: "How do you identify?" Inclusive, one tap per option, no dropdown.
 */

import React from 'react';
import { View } from 'react-native';
import { StepProps } from './types';
import { StepActions, StepLayout } from './StepLayout';
import { OptionCard } from './OptionCard';
import { useTheme } from '../../../design';
import { t } from '../../../i18n';
import { GENDER_OPTIONS } from '../../../constants/gender';
import { isStepComplete } from '../../../features/onboarding/model';

export const GenderStep: React.FC<StepProps> = ({ draft, patch, onNext }) => {
  const { space } = useTheme();
  return (
    <StepLayout
      icon="gender"
      title={t('onboarding.gender.title')}
      hint={t('onboarding.gender.hint')}
      actions={<StepActions onContinue={onNext} continueDisabled={!isStepComplete('gender', draft)} />}
    >
      <View accessibilityRole="radiogroup" style={{ gap: space.sm }}>
        {GENDER_OPTIONS.map((option) => (
          <OptionCard
            key={option.value}
            label={t(option.label)}
            selected={draft.gender === option.value}
            onPress={() => patch({ gender: option.value })}
          />
        ))}
      </View>
    </StepLayout>
  );
};
