// design: tokens-only
/**
 * Gender Step: "How do you identify?" Inclusive, one tap per option, no dropdown.
 */

import React, { useState } from 'react';
import { View } from 'react-native';
import { StepProps } from './types';
import { StepActions, StepLayout } from './StepLayout';
import { OptionCard } from './OptionCard';
import { useTheme } from '../../../design';
import { t } from '../../../i18n';
import { GENDER_OPTIONS } from '../../../constants/gender';

export const GenderStep: React.FC<StepProps> = ({ data, onNext, onBack }) => {
  const { space } = useTheme();
  const [selected, setSelected] = useState(data.gender);

  const handleContinue = () => {
    if (selected) onNext({ gender: selected });
  };

  return (
    <StepLayout
      icon="gender"
      title={t('onboarding.gender.title')}
      hint={t('onboarding.gender.hint')}
      actions={<StepActions onContinue={handleContinue} continueDisabled={!selected} onBack={onBack} />}
    >
      <View accessibilityRole="radiogroup" style={{ gap: space.sm }}>
        {GENDER_OPTIONS.map((option) => (
          <OptionCard
            key={option.value}
            label={t(option.label)}
            selected={selected === option.value}
            onPress={() => setSelected(option.value)}
          />
        ))}
      </View>
    </StepLayout>
  );
};
