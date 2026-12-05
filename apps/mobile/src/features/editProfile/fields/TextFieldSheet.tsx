import React, { useEffect } from 'react';
import { View, type TextInputProps } from 'react-native';
import { Button, Sheet, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { ProfileField } from '../ProfileField';
import { useDiscardGuard } from './useDiscardGuard';
import { useFieldDraft } from './useFieldDraft';

interface Props {
  visible: boolean;
  /** Sheet title and the visible label of the field. */
  title: string;
  /** The saved text ('' when none). */
  initial: string;
  placeholder?: string;
  /** Cuts or cleans what is typed (digits only, code-point limit). */
  transform?: (text: string) => string;
  /** A message for an invalid draft, or null. */
  validate?: (text: string) => string | null;
  /** Shows "n of max" under the field. */
  counterMax?: number;
  /** Sends the (trimmed) text; rejects when the server refused it. */
  onSave: (text: string) => Promise<void>;
  /** The words for a failed save (default: the server's message). */
  readError?: (error: unknown) => string | null;
  /** The save went through: the caller closes the sheet and shows the toast. */
  onSaved: () => void;
  onClose: () => void;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  keyboardType?: TextInputProps['keyboardType'];
  maxLength?: number;
  accessibilityLabel?: string;
  /** Below Save (the "Show on profile" switch). */
  footer?: React.ReactNode;
  /** Between the field and Save (city suggestions); gets the draft so a tap can fill it. */
  afterField?: (draft: { value: string; setValue: (text: string) => void }) => React.ReactNode;
}

const trim = (text: string) => text.trim();

/** One text field in a sheet with inline validation and a Save button that is off until something changed. */
export function TextFieldSheet({
  visible,
  title,
  initial,
  placeholder,
  transform,
  validate,
  counterMax,
  onSave,
  readError,
  onSaved,
  onClose,
  autoCapitalize,
  keyboardType,
  maxLength,
  accessibilityLabel,
  footer,
  afterField,
}: Readonly<Props>) {
  const { space } = useTheme();
  const draft = useFieldDraft({
    initial,
    normalize: trim,
    validate,
    readError,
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

  const count = Array.from(draft.value).length;
  return (
    <Sheet visible={visible} onClose={requestClose} title={title} closeLabel={t('common.close')}>
      <View style={{ gap: space.sm }}>
        <ProfileField
          label={title}
          accessibilityLabel={accessibilityLabel ?? title}
          value={draft.value}
          onChangeText={(text) => draft.setValue(transform ? transform(text) : text)}
          placeholder={placeholder}
          maxLength={maxLength}
          autoCapitalize={autoCapitalize}
          keyboardType={keyboardType}
          autoFocus
          error={draft.error ?? undefined}
          footer={
            counterMax ? (
              <Text variant="caption" color={count >= counterMax ? 'danger' : 'textMuted'} style={{ textAlign: 'right' }}>
                {t('detailsEdit.counter', { count, max: counterMax })}
              </Text>
            ) : undefined
          }
        />
        {afterField ? afterField({ value: draft.value, setValue: draft.setValue }) : null}
        <Button
          label={draft.failed ? t('editProfile.tryAgain') : t('editProfile.saveField')}
          loading={draft.saving}
          disabled={!draft.dirty}
          onPress={() => void draft.submit()}
        />
        {footer}
      </View>
    </Sheet>
  );
}
