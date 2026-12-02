// design: tokens-only
/**
 * Edit Prompts Screen
 *
 * Allows users to pick prompts and write answers.
 * Max 3 prompts per profile (quality ceiling — anti-dopamine design).
 * A coach hint under the answer gives one tip at a time; it never rewrites or blocks saving.
 * Single-button feedback is a toast; removing a prompt is still confirmed with an Alert.
 *
 * Flow: Browse categories → select prompt → write answer → save
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { promptsApi, ProfilePrompt, PromptCategoryGroup, Prompt } from '../../api/prompts';
import { Icon, Text, useTheme, useToast } from '../../design';
import { t } from '../../i18n';
import { WritingTips } from '../../features/coach/TipsPanel';
import { MAX_WRITTEN_PROMPTS } from '../../features/prompts/limits';
import { makeEditPromptsStyles } from './editPrompts.styles';

const MAX_ANSWER_LENGTH = 300;
const MIN_ANSWER_LENGTH = 5;

const serverMessage = (error: unknown): string | null => {
  const message = (error as { response?: { data?: { message?: unknown } } } | null)?.response?.data?.message;
  return typeof message === 'string' && message.trim() ? message : null;
};

export const EditPromptsScreen: React.FC = () => {
  const toast = useToast();
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => makeEditPromptsStyles(theme), [theme]);

  // State
  const [myPrompts, setMyPrompts] = useState<ProfilePrompt[]>([]);
  const [categories, setCategories] = useState<PromptCategoryGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Editing state
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [selectedPrompt, setSelectedPrompt] = useState<Prompt | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [promptsData, myData] = await Promise.all([
        promptsApi.getAllPrompts(),
        promptsApi.getMyPrompts(),
      ]);
      setCategories(promptsData.categories);
      setMyPrompts(myData);
    } catch {
      toast.show({ message: t('prompts.loadFailed'), tone: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSlotPress = (slot: number) => {
    const existing = myPrompts.find((p) => p.order === slot);
    if (existing) {
      // Edit existing answer
      setEditingSlot(slot);
      setSelectedPrompt({
        id: existing.prompt.id,
        text: existing.prompt.text,
        category: existing.prompt.category,
        sortOrder: 0,
        isActive: true,
      });
      setAnswerText(existing.answer);
    } else {
      // Pick a new prompt
      setEditingSlot(slot);
      setShowPicker(true);
    }
  };

  const handlePromptSelect = (prompt: Prompt) => {
    setSelectedPrompt(prompt);
    setAnswerText('');
    setShowPicker(false);
  };

  const handleSave = async () => {
    if (!selectedPrompt || editingSlot === null) return;
    if (answerText.length < MIN_ANSWER_LENGTH) {
      toast.show({ message: t('prompts.tooShort', { min: MIN_ANSWER_LENGTH }), tone: 'error' });
      return;
    }

    try {
      setIsSaving(true);
      await promptsApi.savePromptAnswer({
        promptId: selectedPrompt.id,
        answer: answerText,
        order: editingSlot,
      });
      // Reload data to refresh
      const updated = await promptsApi.getMyPrompts();
      setMyPrompts(updated);
      setEditingSlot(null);
      setSelectedPrompt(null);
      setAnswerText('');
    } catch (error: unknown) {
      toast.show({ message: serverMessage(error) ?? t('prompts.saveFailed'), tone: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemove = (order: number) => {
    Alert.alert(t('prompts.removeTitle'), t('prompts.removeBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('prompts.removeConfirm'),
        style: 'destructive',
        onPress: async () => {
          try {
            await promptsApi.removePromptAnswer(order);
            setMyPrompts((prev) => prev.filter((p) => p.order !== order));
          } catch {
            toast.show({ message: t('prompts.removeFailed'), tone: 'error' });
          }
        },
      },
    ]);
  };

  const handleCancel = () => {
    setEditingSlot(null);
    setSelectedPrompt(null);
    setAnswerText('');
    setShowPicker(false);
  };

  // Loading state
  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text variant="body" color="textSecondary" style={styles.loadingText}>
          {t('prompts.loading')}
        </Text>
      </View>
    );
  }

  // Prompt picker view
  if (showPicker) {
    const usedPromptIds = myPrompts.map((p) => p.prompt.id);

    return (
      <ScrollView style={styles.container}>
        <View style={styles.pickerHeader}>
          <TouchableOpacity accessibilityRole="button" onPress={handleCancel} style={styles.headerAction}>
            <Text variant="callout" color="primary">
              {t('prompts.back')}
            </Text>
          </TouchableOpacity>
          <Text variant="headline" accessibilityRole="header">
            {t('prompts.pickerTitle')}
          </Text>
          <View style={styles.headerAction} />
        </View>

        <Text variant="body" color="textSecondary" style={styles.pickerSubtitle}>
          {t('prompts.pickerSubtitle')}
        </Text>

        {categories.map((cat) => (
          <View key={cat.category} style={styles.categorySection}>
            <Text variant="headline" style={styles.categoryHeader}>
              {cat.emoji} {cat.label}
            </Text>
            {cat.prompts
              .filter((p) => !usedPromptIds.includes(p.id))
              .map((prompt) => (
                <TouchableOpacity
                  accessibilityRole="button"
                  key={prompt.id}
                  style={styles.promptOption}
                  onPress={() => handlePromptSelect(prompt)}
                >
                  <Text variant="body" style={styles.promptOptionText}>
                    {prompt.text}
                  </Text>
                  <Icon name="plus" size={24} color="primary" />
                </TouchableOpacity>
              ))}
          </View>
        ))}

        <View style={styles.bottomSpacer} />
      </ScrollView>
    );
  }

  // Answer editor view
  if (editingSlot !== null && selectedPrompt) {
    const saveBlocked = isSaving || answerText.length < MIN_ANSWER_LENGTH;
    return (
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView style={styles.editorContainer} keyboardShouldPersistTaps="handled">
          <View style={styles.pickerHeader}>
            <TouchableOpacity accessibilityRole="button" onPress={handleCancel} style={styles.headerAction}>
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
              onPress={handleSave}
              disabled={saveBlocked}
              style={[styles.headerAction, styles.headerActionEnd]}
            >
              <Text variant="headline" color="primary" style={saveBlocked ? styles.saveDisabled : undefined}>
                {isSaving ? '…' : t('prompts.save')}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.editorPrompt}>
            <Text variant="prompt">{selectedPrompt.text}</Text>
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
            onChangeText={setAnswerText}
            autoFocus
          />

          <Text variant="caption" color="textMuted" style={styles.charCount}>
            {t('prompts.count', { count: answerText.length, max: MAX_ANSWER_LENGTH })}
          </Text>

          <WritingTips text={answerText} kind="prompt" />
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // Main view — show 3 prompt slots
  return (
    <ScrollView style={styles.container}>
      <View style={styles.headerSection}>
        <Text variant="title1" accessibilityRole="header" style={styles.headerTitle}>
          {t('prompts.title')}
        </Text>
        <Text variant="body" color="textSecondary">
          {t('prompts.subtitle', { max: MAX_WRITTEN_PROMPTS })}
        </Text>
      </View>

      {/* 3 prompt slots */}
      {[0, 1, 2].map((slot) => {
        const existing = myPrompts.find((p) => p.order === slot);

        if (existing) {
          return (
            <View key={slot} style={styles.filledSlot}>
              <View style={styles.filledSlotContent}>
                <Text variant="callout" color="textSecondary" style={styles.filledQuestion}>
                  {existing.prompt.text}
                </Text>
                <Text variant="body">{existing.answer}</Text>
              </View>
              <View style={styles.slotActions}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t('prompts.edit', { text: existing.prompt.text })}
                  style={styles.slotAction}
                  onPress={() => handleSlotPress(slot)}
                >
                  <Icon name="edit" size={20} />
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t('prompts.remove', { text: existing.prompt.text })}
                  style={styles.slotAction}
                  onPress={() => handleRemove(slot)}
                >
                  <Icon name="close" size={20} color="danger" />
                </TouchableOpacity>
              </View>
            </View>
          );
        }

        return (
          <TouchableOpacity
            accessibilityRole="button"
            key={slot}
            style={styles.emptySlot}
            onPress={() => handleSlotPress(slot)}
          >
            <Icon name="plus" size={24} color="primary" />
            <Text variant="body" color="textSecondary">
              {t('prompts.add')}
            </Text>
          </TouchableOpacity>
        );
      })}

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
};
