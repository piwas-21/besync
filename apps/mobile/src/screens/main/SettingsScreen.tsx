// design: tokens-only
/**
 * BeSync Settings Screen
 *
 * R2.8: user settings and account management, built from sections in features/settings:
 * visibility (the free profile pause), notifications, passes, trust, privacy and the account.
 * Single-button feedback is a toast; confirms (sign out, export, notification settings) stay native.
 */

import React from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SettingRow } from '../../components/SettingRow';
import { Text, useTheme } from '../../design';
import { ReadReceiptsRow } from '../../features/chat/ReadReceiptsRow';
import { PauseToggle } from '../../features/pause/PauseToggle';
import { AccountSettings } from '../../features/settings/AccountSettings';
import { NotificationSettings } from '../../features/settings/NotificationSettings';
import { PrivacySettings } from '../../features/settings/PrivacySettings';
import { SettingsSection } from '../../features/settings/SettingsSection';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';

const FOOTER_EXTRA_SPACE = 40;

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, space } = useTheme();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: space.md }}
    >
      <SettingsSection title={t('settings.section.visibility')}>
        <View style={{ padding: space.md }}>
          <PauseToggle />
        </View>
      </SettingsSection>

      <NotificationSettings />

      <SettingsSection title={t('settings.section.chat')}>
        <ReadReceiptsRow />
      </SettingsSection>

      <SettingsSection title={t('settings.section.passes')}>
        <SettingRow
          icon="star"
          label={t('settings.passes.label')}
          subtitle={t('settings.passes.sub')}
          onPress={() => navigation.navigate('Premium')}
        />
      </SettingsSection>

      <SettingsSection title={t('settings.section.trust')}>
        <SettingRow
          icon="check-circle"
          label={t('settings.verification.label')}
          subtitle={t('settings.verification.sub')}
          onPress={() => navigation.navigate('Verification')}
        />
      </SettingsSection>

      <PrivacySettings />
      <AccountSettings />

      <View style={{ alignItems: 'center', paddingVertical: space.xl, paddingBottom: space.xl + FOOTER_EXTRA_SPACE }}>
        <Text variant="headline" color="primary">
          {t('common.brand')}
        </Text>
        <Text variant="caption" color="textMuted" style={{ marginTop: space.xxs }}>
          {t('settings.footer.version')}
        </Text>
        <Text variant="caption" color="textMuted" style={{ marginTop: space.xxs }}>
          {t('settings.footer.tagline')}
        </Text>
      </View>
    </ScrollView>
  );
};
