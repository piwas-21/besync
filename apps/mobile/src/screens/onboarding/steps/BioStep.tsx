/**
 * Bio Step — "Tell us about you"
 * Encouraging, not pushy. Skippable. Shows character count.
 * Enhancement: "A thoughtful bio attracts thoughtful people."
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { StepProps } from './types';
import { COLORS, SPACING, FONT_SIZES } from '../../../constants';

const MAX_BIO_LENGTH = 300;

export const BioStep: React.FC<StepProps> = ({ data, onNext, onBack, onSkip }) => {
  const [bio, setBio] = useState(data.bio);

  const handleContinue = () => {
    onNext({ bio: bio.trim() });
  };

  return (
    <View style={styles.container}>
      <View style={styles.questionSection}>
        <Text style={styles.emoji}>✍️</Text>
        <Text style={styles.question}>Tell us about you</Text>
        <Text style={styles.hint}>
          A thoughtful bio attracts thoughtful people.{'\n'}
          What makes you, you?
        </Text>
      </View>

      <View style={styles.inputSection}>
        <TextInput
          accessibilityLabel="Bio"
          style={styles.textArea}
          placeholder="I'm passionate about..."
          placeholderTextColor={COLORS.textMuted}
          value={bio}
          onChangeText={(text) => setBio(text.slice(0, MAX_BIO_LENGTH))}
          multiline
          numberOfLines={5}
          textAlignVertical="top"
          maxLength={MAX_BIO_LENGTH}
        />
        <Text style={styles.charCount}>
          {bio.length}/{MAX_BIO_LENGTH}
        </Text>
      </View>

      <View style={styles.actionSection}>
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.continueButton}
          onPress={handleContinue}
        >
          <Text style={styles.continueText}>
            {bio.trim() ? 'Continue' : 'Continue without bio'}
          </Text>
        </TouchableOpacity>

        <View style={styles.bottomRow}>
          {onBack && (
            <TouchableOpacity accessibilityRole="button" style={styles.backButton} onPress={onBack}>
              <Text style={styles.backText}>← Back</Text>
            </TouchableOpacity>
          )}
          {onSkip && (
            <TouchableOpacity accessibilityRole="button" style={styles.skipButton} onPress={onSkip}>
              <Text style={styles.skipText}>Skip for now</Text>
            </TouchableOpacity>
          )}
        </View>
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
  inputSection: {
    paddingHorizontal: SPACING.sm,
  },
  textArea: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.md,
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 120,
    lineHeight: 22,
  },
  charCount: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.xs,
    textAlign: 'right',
    marginTop: SPACING.xs,
  },
  actionSection: {
    gap: SPACING.sm,
  },
  continueButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    minHeight: 52,
    justifyContent: 'center',
  },
  continueText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  backButton: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  backText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
  },
  skipButton: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  skipText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
  },
});
