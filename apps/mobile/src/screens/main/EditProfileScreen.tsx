// design: tokens-only
/**
 * BeSync Edit Profile Screen
 *
 * Profile creation and editing form. Handles both create (no existing profile) and edit
 * (existing profile) modes. State, validation and the field/chip/photo pieces live in
 * src/features/editProfile.
 */

import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { usePhotoManager } from '../../hooks/usePhotoManager';
import { PhotoManager } from '../../components/PhotoManager';
import { Button, PressableScale, Icon, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { IntentionChips } from '../../features/editProfile/IntentionChips';
import { PhotosStep } from '../../features/editProfile/PhotosStep';
import { ProfileField } from '../../features/editProfile/ProfileField';
import { useEditProfile } from '../../features/editProfile/useEditProfile';
import {
  BIO_MAX_LENGTH,
  DISPLAY_NAME_MAX,
} from '../../features/editProfile/validateProfileForm';

type EditProfileNavigationProp = NativeStackNavigationProp<RootStackParamList, 'EditProfile'>;
type EditProfileRouteProp = RouteProp<RootStackParamList, 'EditProfile'>;

/** From this many characters left the bio counter turns into a warning. */
const BIO_WARN_REMAINING = 50;

export const EditProfileScreen: React.FC = () => {
  const navigation = useNavigation<EditProfileNavigationProp>();
  const route = useRoute<EditProfileRouteProp>();
  const { colors, space } = useTheme();
  const isEditMode = route.params?.mode === 'edit';
  const goBack = () => navigation.goBack();

  // Create mode: no profile yet, so don't fetch /photos until the profile exists.
  const photoManager = usePhotoManager({ autoLoad: isEditMode });
  const form = useEditProfile({ isEditMode, goBack });

  if (form.profileCreated) {
    return <PhotosStep manager={photoManager} onDone={goBack} />;
  }

  if (form.isFetching) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text variant="body" color="textSecondary" style={{ marginTop: space.md }}>
          {t('editProfile.loading')}
        </Text>
      </View>
    );
  }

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
            onPress={goBack}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.surface,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Icon name="x" size={20} />
          </PressableScale>
          <Text variant="title2" accessibilityRole="header">
            {isEditMode ? t('editProfile.titleEdit') : t('editProfile.titleCreate')}
          </Text>
          <View style={{ width: 44 }} />
        </View>

        {!isEditMode && (
          <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginBottom: space.xl }}>
            {t('editProfile.createSubtitle')}
          </Text>
        )}

        {/* Photos - edit mode only (a profile must exist first) */}
        {isEditMode && (
          <View style={{ marginBottom: space.lg }}>
            <Text variant="label" color="textSecondary" accessibilityRole="header" style={{ marginBottom: space.xs }}>
              {t('editProfile.photos.label')}
            </Text>
            <PhotoManager manager={photoManager} />
          </View>
        )}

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

        {/* Date of birth: only when creating */}
        {!isEditMode && (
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
        )}

        <ProfileField
          label={t('editProfile.gender.label')}
          accessibilityLabel={t('editProfile.gender.label')}
          value={form.gender}
          onChangeText={form.setGender}
          placeholder={t('editProfile.gender.placeholder')}
          maxLength={50}
        />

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
          <IntentionChips value={form.datingMode} onChange={form.setDatingMode} />
        </View>

        <View style={{ marginTop: space.lg }}>
          <Button
            label={isEditMode ? t('editProfile.save') : t('editProfile.create')}
            loading={form.isLoading}
            onPress={form.handleSave}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
