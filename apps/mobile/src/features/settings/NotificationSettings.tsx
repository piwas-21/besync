import React from 'react';
import { Alert, Linking } from 'react-native';
import { useToast } from '../../design';
import { SettingRow } from '../../components/SettingRow';
import { useNotifications } from '../../hooks/useNotifications';
import { useNotificationPreferences } from '../../hooks/useNotificationPreferences';
import type { NotificationPreferences } from '../../api/notifications';
import { t } from '../../i18n';
import { SettingsSection } from './SettingsSection';

/** Push permission (the master row, owned by the phone) and the two per-type preferences (the server). */
export function NotificationSettings() {
  const toast = useToast();
  const push = useNotifications();
  const { preferences, isLoading: prefsLoading, setPreference } = useNotificationPreferences();

  const changePreference = async (key: keyof NotificationPreferences, value: boolean) => {
    const saved = await setPreference(key, value);
    if (!saved) toast.show({ message: t('settings.pref.failed'), tone: 'error' });
  };

  const handlePushToggle = (next: boolean) => {
    if (next) {
      void push.enable();
      return;
    }
    // Permission can only be withdrawn in the system settings; this is a confirm, so it stays an Alert.
    Alert.alert(t('settings.push.offTitle'), t('settings.push.offMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('settings.push.openSettings'), onPress: () => void Linking.openSettings() },
    ]);
  };

  const blockedSubtitle = push.permission === 'denied' ? t('settings.push.blocked') : undefined;
  const pushSubtitle = push.isSupported ? blockedSubtitle : t('settings.push.unsupported');

  return (
    <SettingsSection title={t('settings.section.notifications')}>
      <SettingRow
        icon="notifications"
        label={t('settings.push.label')}
        subtitle={pushSubtitle}
        value={push.permission === 'granted'}
        onValueChange={handlePushToggle}
        switchDisabled={!push.isSupported}
      />
      <SettingRow
        icon="heart"
        label={t('settings.matches.label')}
        value={preferences?.newMatch ?? true}
        onValueChange={(next) => void changePreference('newMatch', next)}
        switchDisabled={prefsLoading || !preferences}
      />
      <SettingRow
        icon="chat"
        label={t('settings.messages.label')}
        subtitle={t('settings.messages.sub')}
        value={preferences?.newMessage ?? true}
        onValueChange={(next) => void changePreference('newMessage', next)}
        switchDisabled={prefsLoading || !preferences}
      />
    </SettingsSection>
  );
}
