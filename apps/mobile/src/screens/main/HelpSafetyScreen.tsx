// design: tokens-only
/**
 * Help & safety centre: first-date tips, how verification, reports, blocks and the date check-in
 * work, privacy links, support contact and the emergency number. Static text plus navigation.
 */

import React from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Text, screenGutter, useTheme } from '../../design';
import { ContactSupport } from '../../features/help/ContactSupport';
import { HelpLine, HelpSection } from '../../features/help/HelpSection';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';

const TIP_KEYS = [
  'help.tips.public',
  'help.tips.friend',
  'help.tips.transport',
  'help.tips.sober',
  'help.tips.leave',
  'help.tips.call',
] as const;

export const HelpSafetyScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, space } = useTheme();
  const go = (route: 'Verification' | 'BlockedUsers' | 'Privacy' | 'Terms' | 'Settings') => () =>
    navigation.navigate(route);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: screenGutter, paddingBottom: space.xxl }}
    >
      <Text variant="callout" color="textSecondary" style={{ marginBottom: space.md }}>
        {t('help.intro')}
      </Text>

      <HelpSection title={t('help.emergency.title')} testID="help-emergency">
        <HelpLine>{t('help.emergency.body')}</HelpLine>
      </HelpSection>

      <HelpSection title={t('help.tips.title')}>
        {TIP_KEYS.map((key) => (
          <HelpLine key={key}>{t(key)}</HelpLine>
        ))}
      </HelpSection>

      <HelpSection title={t('help.verification.title')}>
        <HelpLine>{t('help.verification.email')}</HelpLine>
        <HelpLine>{t('help.verification.phone')}</HelpLine>
        <HelpLine>{t('help.verification.selfie')}</HelpLine>
        <HelpLine>{t('help.verification.note')}</HelpLine>
        <View style={{ marginTop: space.xs }}>
          <Button label={t('help.verification.cta')} icon="shield" variant="secondary" onPress={go('Verification')} />
        </View>
      </HelpSection>

      <HelpSection title={t('help.reports.title')}>
        <HelpLine>{t('help.reports.block')}</HelpLine>
        <HelpLine>{t('help.reports.report')}</HelpLine>
        <HelpLine>{t('help.reports.noPromise')}</HelpLine>
        <View style={{ marginTop: space.xs }}>
          <Button label={t('help.reports.cta')} icon="user-x" variant="secondary" onPress={go('BlockedUsers')} />
        </View>
      </HelpSection>

      <HelpSection title={t('help.checkin.title')}>
        <HelpLine>{t('help.checkin.what')}</HelpLine>
        <HelpLine>{t('help.checkin.private')}</HelpLine>
        <HelpLine>{t('help.checkin.share')}</HelpLine>
      </HelpSection>

      <HelpSection title={t('help.privacy.title')}>
        <HelpLine>{t('help.privacy.body')}</HelpLine>
        <View style={{ gap: space.xs, marginTop: space.xs }}>
          <Button label={t('help.privacy.policy')} icon="shield" variant="secondary" onPress={go('Privacy')} />
          <Button label={t('help.privacy.terms')} icon="file-text" variant="secondary" onPress={go('Terms')} />
          <Button label={t('help.privacy.settings')} icon="settings" variant="secondary" onPress={go('Settings')} />
        </View>
      </HelpSection>

      <HelpSection title={t('help.contact.title')}>
        <HelpLine>{t('help.contact.body')}</HelpLine>
        <ContactSupport />
      </HelpSection>
    </ScrollView>
  );
};
