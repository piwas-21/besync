// design: tokens-only
/**
 * Name Step: "What should people call you?" A warm, low-commitment first question.
 */

import React, { useState } from 'react';
import { TextInput } from 'react-native';
import { StepProps } from './types';
import { FieldError, StepActions, StepLayout, useFieldStyle } from './StepLayout';
import { useTheme } from '../../../design';
import { t } from '../../../i18n';

const MIN_NAME = 2;
const MAX_NAME = 30;

export const NameStep: React.FC<StepProps> = ({ data, onNext }) => {
  const { colors } = useTheme();
  const [name, setName] = useState(data.displayName);
  const [error, setError] = useState('');
  const fieldStyle = useFieldStyle(error !== '');

  const handleContinue = () => {
    const trimmed = name.trim();
    if (trimmed.length < MIN_NAME) {
      setError(t('onboarding.name.tooShort'));
      return;
    }
    if (trimmed.length > MAX_NAME) {
      setError(t('onboarding.name.tooLong'));
      return;
    }
    onNext({ displayName: trimmed });
  };

  return (
    <StepLayout
      icon="profile"
      title={t('onboarding.name.title')}
      hint={t('onboarding.name.hint')}
      actions={<StepActions onContinue={handleContinue} continueDisabled={!name.trim()} />}
    >
      <TextInput
        accessibilityLabel={t('onboarding.name.label')}
        style={fieldStyle}
        placeholder={t('onboarding.name.placeholder')}
        placeholderTextColor={colors.textMuted}
        value={name}
        onChangeText={(text) => {
          setName(text);
          setError('');
        }}
        autoFocus
        maxLength={MAX_NAME}
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={handleContinue}
      />
      <FieldError message={error} />
    </StepLayout>
  );
};
