import React from 'react';
import { t } from '../../../i18n';
import { DISPLAY_NAME_MAX, validateDisplayName } from '../validateProfileForm';
import { TextFieldSheet } from './TextFieldSheet';

interface Props {
  visible: boolean;
  /** The saved name. */
  initial: string;
  /** Sends the trimmed name; rejects when the server refused it. */
  onSave: (name: string) => Promise<void>;
  /** The save went through: the caller closes the sheet and shows the toast. */
  onSaved: () => void;
  onClose: () => void;
}

/** The display name in a sheet, with inline validation and a Save button. */
export function NameSheet({ visible, initial, onSave, onSaved, onClose }: Readonly<Props>) {
  return (
    <TextFieldSheet
      visible={visible}
      title={t('editProfile.row.name')}
      accessibilityLabel={t('editProfile.name.a11y')}
      initial={initial}
      placeholder={t('editProfile.name.placeholder')}
      maxLength={DISPLAY_NAME_MAX}
      autoCapitalize="words"
      validate={validateDisplayName}
      onSave={onSave}
      onSaved={onSaved}
      onClose={onClose}
    />
  );
}
