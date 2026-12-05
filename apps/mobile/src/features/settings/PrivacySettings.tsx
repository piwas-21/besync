import React from 'react';
import { Alert, Share } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useToast } from '../../design';
import { gdprApi } from '../../api/gdpr';
import { SettingRow } from '../../components/SettingRow';
import { useAnalyticsConsent } from '../../hooks/useAnalyticsConsent';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';
import { SettingsSection } from './SettingsSection';

/** Blocked users, the legal texts, analytics consent and the GDPR data export. */
export function PrivacySettings() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const toast = useToast();
  const analytics = useAnalyticsConsent();
  const [exporting, setExporting] = React.useState(false);

  const changeAnalytics = async (next: boolean) => {
    const saved = await analytics.setGranted(next);
    if (!saved) {
      toast.show({
        message: next ? t('settings.analytics.failedOn') : t('settings.analytics.failedOff'),
        tone: 'error',
      });
    }
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const data = await gdprApi.getPersonalData();
      const json = JSON.stringify(data, null, 2);
      // A choice (close or share), so it stays an Alert.
      Alert.alert(t('settings.export.title'), t('settings.export.message', { count: json.length }), [
        { text: t('common.close'), style: 'cancel' },
        { text: t('settings.export.share'), onPress: () => void Share.share({ message: json }) },
      ]);
    } catch {
      toast.show({ message: t('settings.export.failed'), tone: 'error' });
    } finally {
      setExporting(false);
    }
  };

  return (
    <SettingsSection title={t('settings.section.privacy')}>
      <SettingRow icon="blockUser" label={t('settings.blocked.label')} onPress={() => navigation.navigate('BlockedUsers')} />
      <SettingRow icon="safety" label={t('settings.privacy.label')} onPress={() => navigation.navigate('Privacy')} />
      <SettingRow icon="document" label={t('settings.terms.label')} onPress={() => navigation.navigate('Terms')} />
      {analytics.available ? (
        <SettingRow
          icon="statistics"
          label={t('settings.analytics.label')}
          subtitle={t('settings.analytics.sub')}
          value={analytics.granted}
          onValueChange={changeAnalytics}
          switchDisabled={!analytics.loaded || analytics.saving}
        />
      ) : null}
      <SettingRow
        icon="download"
        label={t('settings.export.label')}
        subtitle={t('settings.export.sub')}
        onPress={handleExport}
      />
    </SettingsSection>
  );
}
