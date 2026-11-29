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
import { t, type TranslationKey } from '../../../i18n';

const GENDER_OPTIONS: readonly { value: string; label: TranslationKey }[] = [
  { value: 'man', label: 'onboarding.gender.man' },
  { value: 'woman', label: 'onboarding.gender.woman' },
  { value: 'non-binary', label: 'onboarding.gender.nonBinary' },
  { value: 'prefer-not-to-say', label: 'onboarding.gender.preferNot' },
];

export const GenderStep: React.FC<StepProps> = ({ data, onNext, onBack }) => {
  const { space } = useTheme();
  const [selected, setSelected] = useState(data.gender);

  const handleContinue = () => {
    if (selected) onNext({ gender: selected });
  };

  return (
    <StepLayout
      icon="user"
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
