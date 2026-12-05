import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme } from '../../design';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';
import { ProfileEntryRow } from './ProfileEntryRow';

/** A group of rows in one card, hairlines between them. */
function MenuGroup({ children }: Readonly<{ children: React.ReactNode }>) {
  const { colors, radius, elevation } = useTheme();
  return (
    <View
      style={[
        elevation.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.lg,
          overflow: 'hidden',
        },
      ]}
    >
      {children}
    </View>
  );
}

interface Props {
  /** The identity card already offers "Edit profile" (the profile is whole): do not list it twice. */
  hideEdit?: boolean;
}

/**
 * The menu under the profile, in two cards: what you show (edit, prompts, Sync Signals) and what
 * you have (Premium). Preferences and dealbreakers live only in the Discover filter sheet (T-222). Verification has its own row above and Settings lives in the header.
 */
export function ProfileMenu({ hideEdit = false }: Readonly<Props>) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { space } = useTheme();

  return (
    <View testID="profile-menu" style={{ gap: space.md }}>
      <MenuGroup>
        {hideEdit ? null : (
          <ProfileEntryRow
            icon="edit"
            label={t('profile.row.edit')}
            hint={t('profile.row.edit.hint')}
            onPress={() => navigation.navigate('EditProfile', { mode: 'edit' })}
          />
        )}
        <ProfileEntryRow
          icon="chat"
          label={t('profile.row.prompts')}
          hint={t('profile.row.prompts.hint')}
          divider={!hideEdit}
          onPress={() => navigation.navigate('EditPrompts')}
        />
        <ProfileEntryRow
          icon="syncSignal"
          label={t('profile.row.signals')}
          hint={t('profile.row.signals.hint')}
          divider
          onPress={() => navigation.navigate('SyncSignals')}
        />
      </MenuGroup>
      <MenuGroup>
        <ProfileEntryRow
          icon="star"
          label={t('profile.row.passes')}
          hint={t('profile.row.passes.hint')}
          onPress={() => navigation.navigate('Premium')}
        />
      </MenuGroup>
    </View>
  );
}
