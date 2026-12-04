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
import { View, ScrollView, ActivityIndicator, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { promptsApi, ProfilePrompt, PromptCategoryGroup, Prompt } from '../../api/prompts';
import { Text, useTheme, useToast } from '../../design';
import { t } from '../../i18n';
import { MIN_ANSWER_LENGTH } from '../../features/prompts/answerLimits';
import { PromptAnswerEditor } from '../../features/prompts/PromptAnswerEditor';
import { PromptPicker } from '../../features/prompts/PromptPicker';
import { PromptSlots } from '../../features/prompts/PromptSlots';
import { makeEditPromptsStyles } from '../../features/prompts/editPromptsStyles';

const serverMessage = (error: unknown): string | null => {
  const message = (error as { response?: { data?: { message?: unknown } } } | null)?.response?.data?.message;
  return typeof message === 'string' && message.trim() ? message : null;
};

export const EditPromptsScreen: React.FC = () => {
  const toast = useToast();
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => makeEditPromptsStyles(theme), [theme]);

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
    return (
      <ScrollView style={styles.container}>
        <PromptPicker
          styles={styles}
          categories={categories}
          usedPromptIds={myPrompts.map((p) => p.prompt.id)}
          onSelect={handlePromptSelect}
          onCancel={handleCancel}
        />
      </ScrollView>
    );
  }

  // Answer editor view
  if (editingSlot !== null && selectedPrompt) {
    return (
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView style={styles.editorContainer} keyboardShouldPersistTaps="handled">
          <PromptAnswerEditor
            styles={styles}
            promptText={selectedPrompt.text}
            answerText={answerText}
            isSaving={isSaving}
            onChangeAnswer={setAnswerText}
            onSave={handleSave}
            onCancel={handleCancel}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // Main view — show 3 prompt slots
  return (
    <ScrollView style={styles.container}>
      <PromptSlots styles={styles} myPrompts={myPrompts} onSlotPress={handleSlotPress} onRemove={handleRemove} />
    </ScrollView>
  );
};
