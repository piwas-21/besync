// design: tokens-only
/**
 * Content of the answer editor view: header with cancel/save, the prompt, the answer field and
 * the writing tips. The screen owns the KeyboardAvoidingView and ScrollView around it.
 */
import React, { useMemo } from 'react';
import { TextInput, TouchableOpacity, View } from 'react-native';
import { Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { WritingTips } from '../coach/TipsPanel';
import { makeEditPromptsStyles } from '../../screens/main/editPrompts.styles';
import { isSaveBlocked, MAX_ANSWER_LENGTH } from './answerLimits';

type PromptAnswerEditorProps = Readonly<{
  promptText: string;
  answerText: string;
  isSaving: boolean;
  onChangeAnswer: (text: string) => void;
  onSave: () => void;
  onCancel: () => void;
}>;

export function PromptAnswerEditor({
  promptText,
  answerText,
  isSaving,
  onChangeAnswer,
  onSave,
  onCancel,
}: PromptAnswerEditorProps) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => makeEditPromptsStyles(theme), [theme]);
  const saveBlocked = isSaveBlocked(isSaving, answerText.length);

  return (
    <>
      <View style={styles.pickerHeader}>
        <TouchableOpacity accessibilityRole="button" onPress={onCancel} style={styles.headerAction}>
          <Text variant="callout" color="primary">
            {t('prompts.cancel')}
          </Text>
        </TouchableOpacity>
        <Text variant="headline" accessibilityRole="header">
          {t('prompts.answerTitle')}
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={isSaving ? t('prompts.saving') : t('prompts.save')}
          accessibilityState={{ disabled: saveBlocked, busy: isSaving }}
          onPress={onSave}
          disabled={saveBlocked}
          style={[styles.headerAction, styles.headerActionEnd]}
        >
          <Text variant="headline" color="primary" style={saveBlocked ? styles.saveDisabled : undefined}>
            {isSaving ? '…' : t('prompts.save')}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.editorPrompt}>
        <Text variant="prompt">{promptText}</Text>
      </View>

      <TextInput
        accessibilityLabel={t('prompts.answerLabel')}
        style={styles.textInput}
        multiline
        maxLength={MAX_ANSWER_LENGTH}
        placeholder={t('prompts.answerPlaceholder')}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        value={answerText}
        onChangeText={onChangeAnswer}
        autoFocus
      />

      <Text variant="caption" color="textMuted" style={styles.charCount}>
        {t('prompts.count', { count: answerText.length, max: MAX_ANSWER_LENGTH })}
      </Text>

      <WritingTips text={answerText} kind="prompt" />
    </>
  );
}
