import React, { useCallback, useMemo } from 'react';
import { View } from 'react-native';
import type { Profile, UpdateProfileData } from '../../../api';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { readApiMessages } from '../../profileDetails/edit/apiMessages';
import { clampCodePoints } from '../../profileDetails/edit/detailsForm';
import { foldCity, suggestCities } from '../../profileDetails/cities';
import { useProfileOptions } from '../../profileDetails/useProfileOptions';
import { buildFieldPatch } from './detailFields';
import { TextFieldSheet } from './TextFieldSheet';
import { useSaveFeedback } from './useSaveFeedback';
import { VisibilityToggle } from './VisibilityToggle';

interface Props {
  visible: boolean;
  profile: Profile;
  save: (patch: UpdateProfileData) => Promise<void>;
  saveOptimistic: (patch: UpdateProfileData) => Promise<boolean>;
  onClose: () => void;
}

/** Module level: the render prop closes over nothing from the sheet. */
const renderCitySuggestions = ({ value, setValue }: { value: string; setValue: (text: string) => void }) => (
  <CitySuggestions query={value} onPick={setValue} />
);

/**
 * Home city: type to search a bundled list of Dutch and Belgian places (no geocoding provider is
 * configured), tap a suggestion to fill the field, or keep what you typed. Only the name is stored.
 */
export function CitySheet({ visible, profile, save, saveOptimistic, onClose }: Readonly<Props>) {
  const { limits } = useProfileOptions();
  const feedback = useSaveFeedback();
  const max = limits.homeCity;

  const onSave = useCallback(
    async (text: string) => {
      const patch = buildFieldPatch(profile, 'homeCity', text, limits.heightCm);
      if (patch && Object.keys(patch).length > 0) await save(patch);
    },
    [limits.heightCm, profile, save],
  );
  const transform = useCallback((text: string) => clampCodePoints(text, max), [max]);

  return (
    <TextFieldSheet
      visible={visible}
      title={t('editProfile.row.homeCity')}
      accessibilityLabel={t('editorV3.city.label')}
      initial={profile.homeCity ?? ''}
      placeholder={t('editorV3.city.placeholder')}
      transform={transform}
      counterMax={max}
      autoCapitalize="words"
      onSave={onSave}
      readError={readApiMessages}
      onSaved={() => {
        onClose();
        feedback.saved();
      }}
      onClose={onClose}
      afterField={renderCitySuggestions}
      footer={
        <VisibilityToggle
          field="homeCity"
          label={t('editProfile.row.homeCity')}
          profile={profile}
          saveOptimistic={saveOptimistic}
        />
      }
    />
  );
}

interface SuggestionsProps {
  query: string;
  onPick: (city: string) => void;
}

export function CitySuggestions({ query, onPick }: Readonly<SuggestionsProps>) {
  const { colors, space, radius } = useTheme();
  const cities = useMemo(() => suggestCities(query), [query]);
  // Nothing to suggest once the field holds exactly one of the suggestions.
  const rest = cities.filter((city) => foldCity(city) !== foldCity(query));
  return (
    <View testID="city-suggestions" accessibilityLabel={t('editorV3.city.suggestions')} style={{ gap: space.xxs }}>
      <Text variant="caption" color="textSecondary">
        {t('editorV3.city.hint')}
      </Text>
      {rest.map((city) => (
        <PressableScale
          key={city}
          testID={`city-suggestion-${city}`}
          accessibilityRole="button"
          accessibilityLabel={city}
          haptic="selection"
          onPress={() => onPick(city)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: 44,
            gap: space.sm,
            paddingHorizontal: space.sm,
            borderRadius: radius.md,
            backgroundColor: colors.surfaceMuted,
          }}
        >
          <Icon name="location" size={20} color="textSecondary" />
          <Text variant="body">{city}</Text>
        </PressableScale>
      ))}
    </View>
  );
}
