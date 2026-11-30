import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, useTheme } from '../../design';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';
import { ProfileEntryRow } from './ProfileEntryRow';

/** The menu under the profile: edit, prompts, who liked you, signals, passes, verification, vault, settings. */
export function ProfileMenu() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { space } = useTheme();

  return (
    <View style={{ marginBottom: space.lg }}>
      <Text variant="title2" accessibilityRole="header" style={{ marginBottom: space.xs }}>
        {t('profile.section.more')}
      </Text>
      <ProfileEntryRow
        icon="edit-2"
        label={t('profile.row.edit')}
        hint={t('profile.row.edit.hint')}
        onPress={() => navigation.navigate('EditProfile', { mode: 'edit' })}
      />
      <ProfileEntryRow
        icon="user"
        label={t('detailsEdit.menu.label')}
        hint={t('detailsEdit.menu.hint')}
        onPress={() => navigation.navigate('DetailsEdit')}
      />
      <ProfileEntryRow
        icon="message-square"
        label={t('profile.row.prompts')}
        hint={t('profile.row.prompts.hint')}
        onPress={() => navigation.navigate('EditPrompts')}
      />
      <ProfileEntryRow
        icon="heart"
        label={t('profile.row.likes')}
        hint={t('profile.row.likes.hint')}
        onPress={() => navigation.navigate('LikesReceived')}
      />
      <ProfileEntryRow
        icon="send"
        label={t('profile.row.signals')}
        hint={t('profile.row.signals.hint')}
        onPress={() => navigation.navigate('SyncSignals')}
      />
      <ProfileEntryRow
        icon="star"
        label={t('profile.row.passes')}
        hint={t('profile.row.passes.hint')}
        onPress={() => navigation.navigate('Premium')}
      />
      <ProfileEntryRow
        icon="check-circle"
        label={t('profile.row.verification')}
        hint={t('profile.row.verification.hint')}
        onPress={() => navigation.navigate('Verification')}
      />
      <ProfileEntryRow
        icon="lock"
        label={t('profile.row.vault')}
        hint={t('profile.row.vault.hint')}
        onPress={() => navigation.navigate('Vault')}
      />
      <ProfileEntryRow
        icon="settings"
        label={t('profile.row.settings')}
        hint={t('profile.row.settings.hint')}
        onPress={() => navigation.navigate('Settings')}
      />
    </View>
  );
}
