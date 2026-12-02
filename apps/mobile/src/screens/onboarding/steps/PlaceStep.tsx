// design: tokens-only
/**
 * Place step: "Where do you call home?" Home city (search the bundled places, tap a suggestion or
 * keep what you typed) and family plans. Height, city and family plans are saved together here.
 */

import React, { useCallback, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Text, useTheme, useToast } from '../../../design';
import { t } from '../../../i18n';
import { isStepComplete } from '../../../features/onboarding/model';
import { saveBasics } from '../../../features/onboarding/syncProfile';
import { CitySuggestions } from '../../../features/editProfile/fields/CitySheet';
import { clampCodePoints } from '../../../features/profileDetails/edit/detailsForm';
import { ChoiceField } from '../../../features/profileDetails/edit/ChoiceField';
import { useProfileOptions } from '../../../features/profileDetails/useProfileOptions';
import { StepActions, StepLayout, useFieldStyle } from './StepLayout';
import type { StepProps } from './types';

export const PlaceStep: React.FC<StepProps> = ({ draft, patch, onNext }) => {
  const { colors, space } = useTheme();
  const toast = useToast();
  const options = useProfileOptions();
  const fieldStyle = useFieldStyle(false);
  const [saving, setSaving] = useState(false);
  const max = options.limits.homeCity;

  const setCity = useCallback((city: string) => patch({ homeCity: clampCodePoints(city, max) }), [patch, max]);

  const handleContinue = async () => {
    const next = { ...draft, homeCity: draft.homeCity.trim() };
    patch({ homeCity: next.homeCity });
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
      icon="location"
      title={t('onboarding.place.title')}
      hint={t('onboarding.place.hint')}
      actions={
        <StepActions
          onContinue={() => void handleContinue()}
          continueDisabled={!isStepComplete('place', draft)}
          loading={saving}
        />
      }
    >
      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.xs }}>
          <Text variant="label" color="textSecondary">
            {t('editProfile.row.homeCity')}
          </Text>
          <TextInput
            accessibilityLabel={t('editorV3.city.label')}
            style={fieldStyle}
            placeholder={t('editorV3.city.placeholder')}
            placeholderTextColor={colors.textMuted}
            value={draft.homeCity}
            onChangeText={setCity}
            autoCapitalize="words"
            autoComplete="postal-address-locality"
            returnKeyType="done"
          />
          <CitySuggestions query={draft.homeCity} onPick={setCity} />
        </View>
        <ChoiceField
          field="kidsWants"
          values={options.enums.kidsWants}
          selected={draft.kidsWants}
          onChange={(kidsWants) => patch({ kidsWants })}
        />
      </View>
    </StepLayout>
  );
};
