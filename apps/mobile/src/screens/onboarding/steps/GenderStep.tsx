/**
 * Gender Step — "How do you identify?"
 * Inclusive, respectful. Chip-based selection (no dropdown).
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { StepProps } from './types';
import { COLORS, SPACING, FONT_SIZES } from '../../../constants';

const GENDER_OPTIONS = [
  { value: 'man', label: 'Man', emoji: '♂️' },
  { value: 'woman', label: 'Woman', emoji: '♀️' },
  { value: 'non-binary', label: 'Non-binary', emoji: '⚧️' },
  { value: 'prefer-not-to-say', label: 'Prefer not to say', emoji: '🤍' },
];

export const GenderStep: React.FC<StepProps> = ({ data, onNext, onBack }) => {
  const [selected, setSelected] = useState(data.gender);

  const handleSelect = (value: string) => {
    setSelected(value);
  };

  const handleContinue = () => {
    if (selected) {
      onNext({ gender: selected });
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.questionSection}>
        <Text style={styles.emoji}>✨</Text>
        <Text style={styles.question}>How do you identify?</Text>
        <Text style={styles.hint}>
          This helps us show you to the right people.
        </Text>
      </View>

      <View style={styles.optionsSection}>
        {GENDER_OPTIONS.map((option) => (
          <TouchableOpacity
            key={option.value}
            style={[
              styles.optionChip,
              selected === option.value && styles.optionChipActive,
            ]}
            onPress={() => handleSelect(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: selected === option.value }}
          >
            <Text style={styles.optionEmoji}>{option.emoji}</Text>
            <Text
              style={[
                styles.optionLabel,
                selected === option.value && styles.optionLabelActive,
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.actionSection}>
        {onBack && (
          <TouchableOpacity accessibilityRole="button" style={styles.backButton} onPress={onBack}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ disabled: !selected }}
          style={[styles.continueButton, !selected && styles.buttonDisabled]}
          onPress={handleContinue}
          disabled={!selected}
        >
          <Text style={styles.continueText}>Continue</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xxl,
    paddingBottom: SPACING.lg,
  },
  questionSection: {
    alignItems: 'center',
  },
  emoji: {
    fontSize: 48,
    marginBottom: SPACING.md,
  },
  question: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  hint: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: SPACING.sm,
  },
  optionsSection: {
    gap: SPACING.md,
  },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    borderWidth: 2,
    borderColor: COLORS.border,
    gap: SPACING.md,
  },
  optionChipActive: {
    borderColor: COLORS.primary,
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
  },
  optionEmoji: {
    fontSize: 22,
  },
  optionLabel: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  optionLabelActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  actionSection: {
    gap: SPACING.md,
  },
  backButton: {
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  backText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
  },
  continueButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    minHeight: 52,
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  continueText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
  },
});
