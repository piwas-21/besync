/**
 * Intention Step — "What brings you to BeSync?"
 * BeSync DIFFERENTIATOR: Intention declaration early in flow.
 * This is how BeSync filters non-serious users naturally.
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
import { INTENTION_OPTIONS } from '../../../constants/intentionBadge';

const ONBOARDING_INTENTIONS = [
  { ...INTENTION_OPTIONS[0], description: 'Ready for your forever person' },
  { ...INTENTION_OPTIONS[1], description: 'Looking for a meaningful connection' },
  { ...INTENTION_OPTIONS[2], description: 'Open to where things go' },
  { ...INTENTION_OPTIONS[3], description: 'Keeping it light for now' },
  { ...INTENTION_OPTIONS[4], description: 'Fun dates, no pressure' },
  { ...INTENTION_OPTIONS[5], description: 'Still exploring what I want' },
];

export const IntentionStep: React.FC<StepProps> = ({ data, onNext, onBack }) => {
  const [selected, setSelected] = useState(data.datingMode);

  const handleContinue = () => {
    if (selected) {
      onNext({ datingMode: selected });
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.questionSection}>
        <Text style={styles.emoji}>💫</Text>
        <Text style={styles.question}>What brings you to BeSync?</Text>
        <Text style={styles.hint}>
          This helps us find people who share your intention.{'\n'}
          You can change this anytime.
        </Text>
      </View>

      <View style={styles.optionsSection}>
        {ONBOARDING_INTENTIONS.map((option) => (
          <TouchableOpacity
            key={option.value}
            style={[
              styles.optionCard,
              selected === option.value && {
                borderColor: option.config.color,
                backgroundColor: option.config.bgColor,
              },
            ]}
            onPress={() => setSelected(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: selected === option.value }}
          >
            <Text style={styles.optionEmoji}>{option.config.icon}</Text>
            <View style={styles.optionText}>
              <Text
                style={[
                  styles.optionLabel,
                  selected === option.value && { color: option.config.color },
                ]}
              >
                {option.config.label}
              </Text>
              <Text style={styles.optionDescription}>{option.description}</Text>
            </View>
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
    lineHeight: 20,
  },
  optionsSection: {
    gap: SPACING.md,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    borderWidth: 2,
    borderColor: COLORS.border,
    gap: SPACING.md,
  },
  optionCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
  },
  optionEmoji: {
    fontSize: 28,
  },
  optionText: {
    flex: 1,
  },
  optionLabel: {
    fontSize: FONT_SIZES.lg,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  optionLabelActive: {
    color: COLORS.textPrimary,
  },
  optionDescription: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    marginTop: 2,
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
