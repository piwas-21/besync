/**
 * Photo Step — "Add a photo"
 * Trust-building tone. Skippable but encouraged.
 * "Your photo helps others trust your profile."
 */

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { StepProps } from './types';
import { COLORS, SPACING, FONT_SIZES } from '../../../constants';

export const PhotoStep: React.FC<StepProps> = ({ onNext, onBack, onSkip }) => {
  // Photo upload will be implemented in R2 (Photo System)
  // For now, this step shows the UI and allows skip
  
  const handleAddPhoto = () => {
    // TODO: R2.4 — Implement photo picker (expo-image-picker)
    // For now, skip to next step
    onNext({ photoUri: null });
  };

  return (
    <View style={styles.container}>
      <View style={styles.questionSection}>
        <Text style={styles.emoji}>📸</Text>
        <Text style={styles.question}>Add a photo</Text>
        <Text style={styles.hint}>
          Your photo helps others recognize the real you.{'\n'}
          Profiles with photos get 9× more connections.
        </Text>
      </View>

      <View style={styles.photoSection}>
        <TouchableOpacity
          style={styles.photoPlaceholder}
          onPress={handleAddPhoto}
          accessibilityLabel="Add a photo"
        >
          <Text style={styles.photoPlaceholderIcon}>+</Text>
          <Text style={styles.photoPlaceholderText}>Tap to add photo</Text>
        </TouchableOpacity>
        <Text style={styles.photoHint}>
          Choose a clear photo of your face.{'\n'}
          No sunglasses, no group photos.
        </Text>
      </View>

      <View style={styles.actionSection}>
        <TouchableOpacity
          style={styles.continueButton}
          onPress={handleAddPhoto}
        >
          <Text style={styles.continueText}>Add Photo</Text>
        </TouchableOpacity>

        <View style={styles.bottomRow}>
          {onBack && (
            <TouchableOpacity style={styles.backButton} onPress={onBack}>
              <Text style={styles.backText}>← Back</Text>
            </TouchableOpacity>
          )}
          {onSkip && (
            <TouchableOpacity style={styles.skipButton} onPress={onSkip}>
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
  photoSection: {
    alignItems: 'center',
  },
  photoPlaceholder: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoPlaceholderIcon: {
    fontSize: 40,
    color: COLORS.textMuted,
    fontWeight: '300',
  },
  photoPlaceholderText: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    marginTop: SPACING.xs,
  },
  photoHint: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: SPACING.md,
    lineHeight: 18,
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
