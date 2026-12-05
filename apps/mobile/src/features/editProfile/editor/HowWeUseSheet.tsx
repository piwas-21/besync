import React from 'react';
import { View } from 'react-native';
import { Icon, Sheet, Text, useTheme } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';

interface Props {
  visible: boolean;
  onClose: () => void;
}

/** The promises, in plain words (religion and politics are special-category data, GDPR art. 9). */
const POINTS: readonly TranslationKey[] = [
  'editProfile.howWeUse.optional',
  'editProfile.howWeUse.visible',
  'editProfile.howWeUse.noAds',
  'editProfile.howWeUse.remove',
  'editProfile.howWeUse.consent',
];

/** "How we use this": what happens to religion and politics, in plain language. */
export function HowWeUseSheet({ visible, onClose }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('editProfile.howWeUse.title')} closeLabel={t('common.close')}>
      <Text variant="body" color="textSecondary" style={{ marginBottom: space.md }}>
        {t('editProfile.howWeUse.intro')}
      </Text>
      <View style={{ gap: space.sm }}>
        {POINTS.map((key) => (
          <View key={key} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
            <Icon name="check" size={20} color="primary" />
            <Text variant="body" style={{ flex: 1 }}>
              {t(key)}
            </Text>
          </View>
        ))}
      </View>
    </Sheet>
  );
}
