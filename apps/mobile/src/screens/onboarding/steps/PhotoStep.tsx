/**
 * Photo Step - "Add a photo"
 * Trust-building tone. At least one uploaded photo is required to continue.
 * Photos upload immediately via the presigned R2 flow (max 6).
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { StepProps } from './types';
import { COLORS, SPACING, FONT_SIZES } from '../../../constants';
import { profileApi } from '../../../api/profile';
import { usePhotoManager } from '../../../hooks/usePhotoManager';
import { PhotoManager } from '../../../components/PhotoManager';
import { type OnboardingData } from '../OnboardingFlow';
import { type DatingMode } from '../../../constants/intentionBadge';

/**
 * Photos are attached to a profile. Create the profile from the current onboarding data,
 * or update the existing one so server state always matches the latest answers
 * (the user may have gone back and edited earlier steps).
 */
const syncProfile = async (data: OnboardingData): Promise<void> => {
  const fields = {
    displayName: data.displayName,
    dateOfBirth: data.dateOfBirth,
    ...(data.gender && { gender: data.gender }),
    ...(data.bio && { bio: data.bio }),
    ...(data.datingMode && { datingMode: data.datingMode as DatingMode }),
  };
  try {
    await profileApi.getMyProfile();
  } catch (error: unknown) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status !== 404) throw error;
    await profileApi.createProfile(fields);
    return;
  }
  await profileApi.updateProfile(fields);
};

export const PhotoStep: React.FC<StepProps> = ({ data, onNext, onBack }) => {
  const [isSyncing, setIsSyncing] = useState(false);
  const prepare = useCallback(() => syncProfile(data), [data]);
  const manager = usePhotoManager({ prepare });
  const { photos, isBusy } = manager;
  const hasPhoto = photos.length > 0;

  const handleContinue = async () => {
    if (!hasPhoto) return;
    setIsSyncing(true);
    try {
      // Push the final onboarding answers (covers edits made after going back).
      await syncProfile(data);
      onNext({ photoUri: photos[0].url });
    } catch {
      Alert.alert('Could not save profile', 'Please check your connection and try again.');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.questionSection}>
        <Text style={styles.emoji}>📸</Text>
        <Text style={styles.question}>Add a photo</Text>
        <Text style={styles.hint}>
          Your photo helps others recognize the real you.{'\n'}
          Add at least one photo to continue (up to 6).
        </Text>
      </View>

      <ScrollView style={styles.photoSection} contentContainerStyle={styles.photoContent}>
        <PhotoManager manager={manager} />
        <Text style={styles.photoHint}>
          Choose a clear photo of your face.{'\n'}
          No sunglasses, no group photos.
        </Text>
      </ScrollView>

      <View style={styles.actionSection}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ disabled: !hasPhoto || isBusy || isSyncing }}
          style={[styles.continueButton, (!hasPhoto || isBusy || isSyncing) && styles.continueDisabled]}
          onPress={handleContinue}
          disabled={!hasPhoto || isBusy || isSyncing}
          accessibilityLabel="Continue"
        >
          <Text style={styles.continueText}>Continue</Text>
        </TouchableOpacity>

        <View style={styles.bottomRow}>
          {onBack && (
            <TouchableOpacity accessibilityRole="button" style={styles.backButton} onPress={onBack} disabled={isBusy}>
              <Text style={styles.backText}>← Back</Text>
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
    flex: 1,
    marginVertical: SPACING.md,
  },
  photoContent: {
    paddingVertical: SPACING.sm,
  },
  continueDisabled: {
    opacity: 0.5,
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
