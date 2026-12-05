import React, { useState } from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { FieldRow } from './FieldRow';
import { HowWeUseSheet } from './HowWeUseSheet';
import { SettingsGroup } from './SettingsGroup';

interface Props {
  /** Opens the existing Religion and politics screen (its consent step is unchanged). */
  onOpen: () => void;
}

/** One row to the sensitive details, and a "How we use this" link; nothing about them is shown or saved here. */
export function PrivateDetailsSection({ onOpen }: Readonly<Props>) {
  const { space } = useTheme();
  const [infoOpen, setInfoOpen] = useState(false);
  return (
    <>
      <SettingsGroup title={t('editProfile.section.private')}>
        <FieldRow
          testID="row-private"
          icon="lock"
          label={t('editProfile.row.private')}
          value={null}
          placeholder={t('editProfile.manage')}
          onPress={onOpen}
        />
      </SettingsGroup>
      <View style={{ alignItems: 'flex-start' }}>
        <PressableScale
          testID="link-how-we-use"
          accessibilityRole="button"
          accessibilityLabel={t('editProfile.howWeUse.a11y')}
          onPress={() => setInfoOpen(true)}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.xs }}
        >
          <Icon name="info" size={16} color="textSecondary" />
          <Text variant="callout" color="textSecondary">
            {t('editProfile.howWeUse')}
          </Text>
        </PressableScale>
      </View>
      <HowWeUseSheet visible={infoOpen} onClose={() => setInfoOpen(false)} />
    </>
  );
}
