import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Button, Sheet, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { ProfileField } from '../ProfileField';
import { DISPLAY_NAME_MAX, validateDisplayName } from '../validateProfileForm';
import { useDiscardGuard } from './useDiscardGuard';
import { useFieldDraft } from './useFieldDraft';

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

/** One field in a sheet: the display name, with inline validation and a Save button. */
export function NameSheet({ visible, initial, onSave, onSaved, onClose }: Props) {
  const { space } = useTheme();
  const draft = useFieldDraft({
    initial,
    validate: validateDisplayName,
    save: (value) => onSave(value.trim()),
    onSaved,
  });
  const { requestClose } = useDiscardGuard(draft.dirty, onClose);
  const { reset } = draft;

  useEffect(() => {
    if (visible) reset(initial);
    // Only a fresh opening resets the draft; a changed `initial` while open must not wipe typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  return (
    <Sheet visible={visible} onClose={requestClose} title={t('editProfile.row.name')} closeLabel={t('common.close')}>
      <View style={{ gap: space.sm }}>
        <ProfileField
          label={t('editProfile.row.name')}
          accessibilityLabel={t('editProfile.name.a11y')}
          value={draft.value}
          onChangeText={draft.setValue}
          placeholder={t('editProfile.name.placeholder')}
          maxLength={DISPLAY_NAME_MAX}
          autoCapitalize="words"
          autoFocus
          error={draft.error ?? undefined}
        />
        <Button
          label={draft.failed ? t('editProfile.tryAgain') : t('editProfile.saveField')}
          loading={draft.saving}
          disabled={!draft.dirty}
          onPress={() => void draft.submit()}
        />
      </View>
    </Sheet>
  );
}
