import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { FieldRow } from './FieldRow';
import { HowWeUseSheet } from './HowWeUseSheet';
import { SettingsGroup } from './SettingsGroup';

interface Props {
  /** Opens the existing Religion and politics screen (its consent step is unchanged). */
  onOpen: () => void;
}

/** One row to the sensitive details, and a "How we use this" link; nothing about them is shown or saved here. */
export function PrivateDetailsSection({ onOpen }: Props) {
  const { space } = useTheme();
  const [infoOpen, setInfoOpen] = useState(false);
  return (
    <>
      <SettingsGroup title={t('editProfile.section.private')}>
        <FieldRow
          testID="row-private"
          label={t('editProfile.row.private')}
          value={null}
          placeholder={t('editProfile.manage')}
          onPress={onOpen}
        />
      </SettingsGroup>
      <View style={{ marginTop: space.xs, alignItems: 'flex-start' }}>
        <Button
          testID="link-how-we-use"
          label={t('editProfile.howWeUse')}
          accessibilityLabel={t('editProfile.howWeUse.a11y')}
          variant="quiet"
          size="sm"
          onPress={() => setInfoOpen(true)}
        />
      </View>
      <HowWeUseSheet visible={infoOpen} onClose={() => setInfoOpen(false)} />
    </>
  );
}
