import React from 'react';
import { t } from '../../../i18n';
import { FieldRow } from './FieldRow';
import { SettingsGroup } from './SettingsGroup';

interface Props {
  /** Opens the existing Religion and politics screen (its consent step is unchanged). */
  onOpen: () => void;
}

/** One row to the sensitive details; nothing about them is shown or saved here. */
export function PrivateDetailsSection({ onOpen }: Props) {
  return (
    <SettingsGroup title={t('editProfile.section.private')}>
      <FieldRow
        testID="row-private"
        label={t('editProfile.row.private')}
        value={null}
        placeholder={t('editProfile.manage')}
        onPress={onOpen}
      />
    </SettingsGroup>
  );
}
