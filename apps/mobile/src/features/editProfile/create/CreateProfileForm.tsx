import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Button, Icon, PressableScale, Text, useTheme } from '../../../design';
import { GENDER_OPTIONS } from '../../../constants/gender';
import { t } from '../../../i18n';
import { IntentionOptionList } from '../fields/IntentionOptionList';
import { OptionList } from '../fields/OptionList';
import { ProfileField } from '../ProfileField';
import { BIO_MAX_LENGTH, DISPLAY_NAME_MAX } from '../validateProfileForm';
import type { useCreateProfile } from './useCreateProfile';

/** From this many characters left the bio counter turns into a warning. */
const BIO_WARN_REMAINING = 50;

interface Props {
  form: ReturnType<typeof useCreateProfile>;
  onClose: () => void;
}

const genderOptions = () => GENDER_OPTIONS.map((option) => ({ value: option.value, label: t(option.label) }));

/** Step one of creating a profile: name, date of birth, gender, bio and what the person is looking for. */
export function CreateProfileForm({ form, onClose }: Props) {
  const { colors, space } = useTheme();
  const nearLimit = form.bio.length > BIO_MAX_LENGTH - BIO_WARN_REMAINING;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl }}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: space.xl,
            marginBottom: space.md,
          }}
        >
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={space.xs}
            onPress={onClose}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.surface,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Icon name="close" size={20} />
          </PressableScale>
          <Text variant="title2" accessibilityRole="header">
            {t('editProfile.titleCreate')}
          </Text>
          <View style={{ width: 44 }} />
        </View>

        <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginBottom: space.xl }}>
          {t('editProfile.createSubtitle')}
        </Text>

        <ProfileField
          label={t('editProfile.name.label')}
          accessibilityLabel={t('editProfile.name.a11y')}
          error={form.errors.displayName}
          value={form.displayName}
          onChangeText={(text) => form.setField('displayName', text)}
          placeholder={t('editProfile.name.placeholder')}
          maxLength={DISPLAY_NAME_MAX}
          autoCapitalize="words"
        />

        <ProfileField
          label={t('editProfile.dob.label')}
          accessibilityLabel={t('editProfile.dob.a11y')}
          error={form.errors.dateOfBirth}
          value={form.dateOfBirth}
          onChangeText={(text) => form.setField('dateOfBirth', text)}
          placeholder={t('editProfile.dob.placeholder')}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
        />

        <View style={{ marginBottom: space.lg }}>
          <Text variant="label" color="textSecondary" accessibilityRole="header" style={{ marginBottom: space.xs }}>
            {t('editProfile.gender.label')}
          </Text>
          <OptionList options={genderOptions()} selected={form.gender || null} onSelect={form.setGender} />
        </View>

        <ProfileField
          label={t('editProfile.bio.label')}
          accessibilityLabel={t('editProfile.bio.label')}
          error={form.errors.bio}
          value={form.bio}
          onChangeText={(text) => form.setField('bio', text)}
          placeholder={t('editProfile.bio.placeholder')}
          multiline
          numberOfLines={4}
          maxLength={BIO_MAX_LENGTH}
          footer={
            <Text variant="caption" color={nearLimit ? 'danger' : 'textMuted'} style={{ textAlign: 'right' }}>
              {t('editProfile.bio.count', { count: form.bio.length, max: BIO_MAX_LENGTH })}
            </Text>
          }
        />

        <View style={{ marginBottom: space.lg }}>
          <Text variant="label" color="textSecondary" accessibilityRole="header" style={{ marginBottom: space.xs }}>
            {t('editProfile.lookingFor')}
          </Text>
          <IntentionOptionList value={form.datingMode} onChange={form.setDatingMode} />
        </View>

        <View style={{ marginTop: space.lg }}>
          <Button label={t('editProfile.create')} loading={form.isLoading} onPress={() => void form.handleCreate()} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
