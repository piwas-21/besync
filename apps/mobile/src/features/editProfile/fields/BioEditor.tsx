import React, { useEffect } from 'react';
import { KeyboardAvoidingView, Modal, Platform, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, PressableScale, resolveFontFamily, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { WritingTips } from '../../coach/TipsPanel';
import { BIO_MAX_LENGTH, validateBio } from '../validateProfileForm';
import { useDiscardGuard } from './useDiscardGuard';
import { useFieldDraft } from './useFieldDraft';

/** From this many characters left the counter turns into a warning. */
export const BIO_WARN_REMAINING = 50;

interface Props {
  visible: boolean;
  /** The saved bio ('' when none). */
  initial: string;
  onSave: (bio: string) => Promise<void>;
  onSaved: () => void;
  onClose: () => void;
}

/** The bio in a full-screen editor: a roomy field, a counter that warns near the limit, Save in the header. */
export function BioEditor({ visible, initial, onSave, onSaved, onClose }: Readonly<Props>) {
  const { colors, type, space, radius, fontsReady } = useTheme();
  const insets = useSafeAreaInsets();
  const draft = useFieldDraft({
    initial,
    validate: validateBio,
    save: (value) => onSave(value.trim()),
    onSaved,
  });
  const { requestClose } = useDiscardGuard(draft.dirty, onClose);
  const { reset } = draft;

  useEffect(() => {
    if (visible) reset(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const remaining = BIO_MAX_LENGTH - draft.value.length;
  const nearLimit = remaining <= BIO_WARN_REMAINING;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={requestClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: space.md,
            paddingVertical: space.xs,
          }}
        >
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={requestClose}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="close" size={24} />
          </PressableScale>
          <Text variant="headline" accessibilityRole="header">
            {t('editProfile.row.bio')}
          </Text>
          <Button
            label={draft.failed ? t('editProfile.tryAgain') : t('editProfile.saveField')}
            size="sm"
            loading={draft.saving}
            disabled={!draft.dirty}
            onPress={() => void draft.submit()}
          />
        </View>

        <View style={{ flex: 1, paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.xs }}>
          <Text variant="callout" color="textSecondary">
            {t('editProfile.bio.hint')}
          </Text>
          <TextInput
            accessibilityLabel={t('editProfile.row.bio')}
            value={draft.value}
            onChangeText={draft.setValue}
            placeholder={t('editProfile.bio.placeholder')}
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.primary}
            multiline
            autoFocus
            textAlignVertical="top"
            style={{
              flex: 1,
              padding: space.md,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: draft.error ? colors.danger : colors.borderStrong,
              backgroundColor: colors.surface,
              color: colors.text,
              fontFamily: resolveFontFamily(type.body.family, type.body.fontWeight, fontsReady),
              fontSize: type.body.fontSize,
            }}
          />
          <WritingTips text={draft.value} kind="bio" />
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: Math.max(insets.bottom, space.sm) }}
          >
            <View style={{ flex: 1 }}>
              {draft.error ? (
                <Text variant="caption" color="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
                  {draft.error}
                </Text>
              ) : null}
            </View>
            <Text
              variant="caption"
              color={nearLimit ? 'danger' : 'textMuted'}
              accessibilityLiveRegion={nearLimit ? 'polite' : 'none'}
            >
              {t('editProfile.bio.count', { count: draft.value.length, max: BIO_MAX_LENGTH })}
            </Text>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
