import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { Profile } from '../../api/profile';
import { Button, Card, Text, useTheme } from '../../design';
import { IntentionBadge } from '../../components/IntentionBadge';
import { t, tp } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';
import { CompletenessRing } from '../completeness/CompletenessRing';
import { genderDisplay } from './genderDisplay';

const AVATAR_SIZE = 96;

/** Complete the profile until it is whole; then the same spot opens the editor. */
export const isProfileComplete = (profile: Profile): boolean =>
  !profile.completeness || profile.completeness.score >= 100;

/**
 * The identity card: the photo (or the initial) inside the completeness ring with its percent badge,
 * the name, "31 years old · Man" (the gender only when it is set), what they look for and one chip
 * button: "Complete profile", or "Edit profile" once the profile is whole. The bio and the voice
 * prompts live in the editor, not here: this tab is a hub, not a second profile page.
 */
export function ProfileHeader({ profile }: Readonly<{ profile: Profile }>) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, radius, space } = useTheme();
  const photo = profile.photos?.find((p) => p.isPrimary) ?? profile.photos?.[0];
  const complete = isProfileComplete(profile);
  const meta = [profile.age != null ? tp('profile.age', profile.age) : null, genderDisplay(profile.gender)]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card testID="profile-identity" padding="md" style={{ alignItems: 'center', paddingVertical: space.xl }}>
      <View style={{ marginBottom: space.md }}>
        <CompletenessRing size={AVATAR_SIZE} completeness={profile.completeness}>
          <View
            style={{
              width: AVATAR_SIZE,
              height: AVATAR_SIZE,
              borderRadius: radius.full,
              overflow: 'hidden',
              backgroundColor: colors.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {photo ? (
              <Image
                testID="profile-avatar-photo"
                source={{ uri: photo.url }}
                contentFit="cover"
                style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}
              />
            ) : (
              <Text variant="display" color="onPrimarySoft" importantForAccessibility="no">
                {profile.displayName?.[0]?.toUpperCase() ?? 'U'}
              </Text>
            )}
          </View>
        </CompletenessRing>
      </View>
      <Text variant="title1" accessibilityRole="header" numberOfLines={2} style={{ textAlign: 'center' }}>
        {profile.displayName}
      </Text>
      {meta ? (
        <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs, textAlign: 'center' }}>
          {meta}
        </Text>
      ) : null}
      {profile.datingMode ? (
        <View style={{ marginTop: space.sm }}>
          <IntentionBadge mode={profile.datingMode} size="md" />
        </View>
      ) : null}
      <View style={{ marginTop: space.md }}>
        <Button
          testID="profile-primary-chip"
          size="sm"
          variant="secondary"
          icon="edit"
          label={complete ? t('profile.row.edit') : t('completeness.cta')}
          accessibilityHint={complete ? t('profile.row.edit.hint') : t('completeness.cta.hint')}
          onPress={() =>
            complete ? navigation.navigate('EditProfile', { mode: 'edit' }) : navigation.navigate('ProfileCompleteness')
          }
        />
      </View>
    </Card>
  );
}
