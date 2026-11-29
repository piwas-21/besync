// design: tokens-only
/**
 * Bio Step: "Tell us about you". Encouraging, never pushy. Skippable; shows the character count.
 */

import React, { useState } from 'react';
import { TextInput } from 'react-native';
import { StepProps } from './types';
import { StepActions, StepLayout, useFieldStyle } from './StepLayout';
import { Text, useTheme } from '../../../design';
import { t } from '../../../i18n';

const MAX_BIO_LENGTH = 300;

export const BioStep: React.FC<StepProps> = ({ data, onNext, onBack, onSkip }) => {
  const { colors, space, type } = useTheme();
  const [bio, setBio] = useState(data.bio);
  const fieldStyle = useFieldStyle(false, 'left');

  return (
    <StepLayout
      icon="edit-3"
      title={t('onboarding.bio.title')}
      hint={t('onboarding.bio.hint')}
      actions={
        <StepActions
          onContinue={() => onNext({ bio: bio.trim() })}
          continueLabel={bio.trim() ? t('onboarding.continue') : t('onboarding.bio.continueEmpty')}
          onBack={onBack}
          onSkip={onSkip}
        />
      }
    >
      <TextInput
        accessibilityLabel={t('onboarding.bio.label')}
        style={[fieldStyle, { minHeight: 140, fontSize: type.body.fontSize, lineHeight: type.body.lineHeight }]}
        placeholder={t('onboarding.bio.placeholder')}
        placeholderTextColor={colors.textMuted}
        value={bio}
        onChangeText={(text) => setBio(text.slice(0, MAX_BIO_LENGTH))}
        multiline
        numberOfLines={5}
        textAlignVertical="top"
        maxLength={MAX_BIO_LENGTH}
      />
      <Text variant="caption" color="textMuted" style={{ textAlign: 'right', marginTop: space.xxs }}>
        {t('onboarding.bio.count', { count: bio.length, max: MAX_BIO_LENGTH })}
      </Text>
    </StepLayout>
  );
};
