/**
 * Edit Prompts Screen
 *
 * Allows users to pick prompts and write answers.
 * Max 3 prompts per profile (quality ceiling — anti-dopamine design).
 *
 * Flow: Browse categories → select prompt → write answer → save
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import {
  promptsApi,
  ProfilePrompt,
  PromptCategoryGroup,
  Prompt,
} from '../../api/prompts';

const MAX_PROMPTS = 3;
const MAX_ANSWER_LENGTH = 300;
const MIN_ANSWER_LENGTH = 5;

export const EditPromptsScreen: React.FC = () => {
  const navigation = useNavigation();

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
    loadData();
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
    } catch (error) {
      Alert.alert('Error', 'Could not load prompts. Please try again.');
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
      Alert.alert('Too short', `Your answer needs at least ${MIN_ANSWER_LENGTH} characters.`);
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
    } catch (error: any) {
      const msg =
        error?.response?.data?.message ?? 'Could not save. Please try again.';
      Alert.alert('Error', msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemove = async (order: number) => {
    Alert.alert(
      'Remove prompt?',
      'This will remove this prompt from your profile.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await promptsApi.removePromptAnswer(order);
              setMyPrompts((prev) => prev.filter((p) => p.order !== order));
            } catch {
              Alert.alert('Error', 'Could not remove prompt.');
            }
          },
        },
      ],
    );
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
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading prompts…</Text>
      </View>
    );
  }

  // Prompt picker view
  if (showPicker) {
    const usedPromptIds = myPrompts.map((p) => p.prompt.id);

    return (
      <ScrollView style={styles.container}>
        <View style={styles.pickerHeader}>
          <TouchableOpacity accessibilityRole="button" onPress={handleCancel}>
            <Text style={styles.cancelText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.pickerTitle}>Choose a prompt</Text>
          <View style={{ width: 60 }} />
        </View>

        <Text style={styles.pickerSubtitle}>
          Pick something that lets people see the real you
        </Text>

        {categories.map((cat) => (
          <View key={cat.category} style={styles.categorySection}>
            <Text style={styles.categoryHeader}>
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
                  <Text style={styles.promptOptionText}>{prompt.text}</Text>
                  <Text style={styles.promptOptionArrow}>+</Text>
                </TouchableOpacity>
              ))}
          </View>
        ))}

        <View style={{ height: SPACING.xxl }} />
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
        <ScrollView style={styles.editorContainer}>
          <View style={styles.pickerHeader}>
            <TouchableOpacity accessibilityRole="button" onPress={handleCancel}>
              <Text style={styles.cancelText}>← Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.pickerTitle}>Your answer</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ disabled: isSaving || answerText.length < MIN_ANSWER_LENGTH }}
              onPress={handleSave}
              disabled={isSaving || answerText.length < MIN_ANSWER_LENGTH}
            >
              <Text
                style={[
                  styles.saveText,
                  (isSaving || answerText.length < MIN_ANSWER_LENGTH) && {
                    opacity: 0.4,
                  },
                ]}
              >
                {isSaving ? '…' : 'Save'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.editorPrompt}>
            <Text style={styles.editorPromptText}>{selectedPrompt.text}</Text>
          </View>

          <TextInput
            accessibilityLabel="Your answer"
            style={styles.textInput}
            multiline
            maxLength={MAX_ANSWER_LENGTH}
            placeholder="Write your answer…"
            placeholderTextColor={COLORS.textMuted}
            value={answerText}
            onChangeText={setAnswerText}
            autoFocus
          />

          <Text style={styles.charCount}>
            {answerText.length}/{MAX_ANSWER_LENGTH}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // Main view — show 3 prompt slots
  return (
    <ScrollView style={styles.container}>
      <View style={styles.headerSection}>
        <Text style={styles.title}>Your prompts</Text>
        <Text style={styles.subtitle}>
          Choose up to {MAX_PROMPTS} prompts to show who you are
        </Text>
      </View>

      {/* 3 prompt slots */}
      {[0, 1, 2].map((slot) => {
        const existing = myPrompts.find((p) => p.order === slot);

        if (existing) {
          return (
            <View key={slot} style={styles.filledSlot}>
              <View style={styles.filledSlotContent}>
                <Text style={styles.filledQuestion}>
                  {existing.prompt.text}
                </Text>
                <Text style={styles.filledAnswer}>{existing.answer}</Text>
              </View>
              <View style={styles.slotActions}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Edit prompt: ${existing.prompt.text}`}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={styles.editButton}
                  onPress={() => handleSlotPress(slot)}
                >
                  <Text style={styles.editButtonText}>✏️</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Remove prompt: ${existing.prompt.text}`}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={styles.removeButton}
                  onPress={() => handleRemove(slot)}
                >
                  <Text style={styles.removeButtonText}>✕</Text>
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
            <Text style={styles.emptySlotIcon}>+</Text>
            <Text style={styles.emptySlotText}>Add a prompt</Text>
          </TouchableOpacity>
        );
      })}

      <View style={{ height: SPACING.xxl }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: SPACING.lg,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: COLORS.textSecondary,
    marginTop: SPACING.md,
    fontSize: FONT_SIZES.md,
  },

  // Header
  headerSection: {
    marginBottom: SPACING.xl,
    marginTop: SPACING.md,
  },
  title: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  subtitle: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
  },

  // Filled slot
  filledSlot: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  filledSlotContent: {
    flex: 1,
    marginRight: SPACING.md,
  },
  filledQuestion: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
    fontWeight: '500',
  },
  filledAnswer: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    lineHeight: 22,
  },
  slotActions: {
    flexDirection: 'column',
    gap: SPACING.xs,
  },
  editButton: {
    padding: SPACING.xs,
  },
  editButtonText: {
    fontSize: 18,
  },
  removeButton: {
    padding: SPACING.xs,
  },
  removeButtonText: {
    fontSize: 16,
    color: COLORS.error,
    fontWeight: '600',
  },

  // Empty slot
  emptySlot: {
    borderWidth: 2,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: SPACING.xl,
    marginBottom: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySlotIcon: {
    fontSize: 28,
    color: COLORS.primary,
    marginBottom: SPACING.xs,
  },
  emptySlotText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
  },

  // Prompt picker
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.lg,
    marginTop: SPACING.sm,
  },
  pickerTitle: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  pickerSubtitle: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
    marginBottom: SPACING.xl,
    textAlign: 'center',
  },
  cancelText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.primary,
    fontWeight: '500',
  },
  saveText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.primary,
    fontWeight: '700',
  },

  // Category sections in picker
  categorySection: {
    marginBottom: SPACING.xl,
  },
  categoryHeader: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  promptOption: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: SPACING.lg,
    marginBottom: SPACING.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  promptOptionText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    flex: 1,
    marginRight: SPACING.md,
  },
  promptOptionArrow: {
    fontSize: 22,
    color: COLORS.primary,
    fontWeight: '700',
  },

  // Answer editor
  editorContainer: {
    flex: 1,
  },
  editorPrompt: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  editorPromptText: {
    fontSize: FONT_SIZES.lg,
    color: COLORS.textPrimary,
    fontWeight: '500',
    lineHeight: 26,
  },
  textInput: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.lg,
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    minHeight: 120,
    textAlignVertical: 'top',
    lineHeight: 22,
  },
  charCount: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    textAlign: 'right',
    marginTop: SPACING.sm,
  },
});

export default EditPromptsScreen;
