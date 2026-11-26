/**
 * BeSync Edit Profile Screen
 * 
 * Profile creation and editing form with BeSync bioluminescent design.
 * Handles both create (no existing profile) and edit (existing profile) modes.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { profileApi, CreateProfileData, UpdateProfileData } from '../../api';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { RootStackParamList } from '../../navigation/types';
import { usePhotoManager } from '../../hooks/usePhotoManager';
import { PhotoManager } from '../../components/PhotoManager';
import { INTENTION_OPTIONS, type DatingMode } from '../../constants/intentionBadge';

type EditProfileNavigationProp = NativeStackNavigationProp<RootStackParamList, 'EditProfile'>;
type EditProfileRouteProp = RouteProp<RootStackParamList, 'EditProfile'>;

const BIO_MAX_LENGTH = 500;
const DISPLAY_NAME_MIN = 2;
const DISPLAY_NAME_MAX = 100;

export const EditProfileScreen: React.FC = () => {
  const navigation = useNavigation<EditProfileNavigationProp>();
  const route = useRoute<EditProfileRouteProp>();
  const isEditMode = route.params?.mode === 'edit';

  // Create mode: no profile yet, so don't fetch /photos until the profile exists.
  const photoManager = usePhotoManager({ autoLoad: isEditMode });
  const [profileCreated, setProfileCreated] = useState(false);

  // Form state
  const [displayName, setDisplayName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [bio, setBio] = useState('');
  const [datingMode, setDatingMode] = useState<DatingMode>('OPEN_TO_EITHER');

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(isEditMode);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Load existing profile data in edit mode
  useEffect(() => {
    if (isEditMode) {
      loadProfile();
    }
  }, [isEditMode]);

  const loadProfile = async () => {
    try {
      setIsFetching(true);
      const profile = await profileApi.getMyProfile();
      setDisplayName(profile.displayName || '');
      setGender(profile.gender || '');
      setBio(profile.bio || '');
      setDatingMode((profile.datingMode as DatingMode) || 'OPEN_TO_EITHER');
      // Note: dateOfBirth is not returned by API (converted to age), 
      // so we leave it empty in edit mode — backend won't update it unless provided
    } catch (error) {
      Alert.alert('Error', 'Could not load profile. Please try again.');
      navigation.goBack();
    } finally {
      setIsFetching(false);
    }
  };

  const validate = useCallback((): boolean => {
    const newErrors: Record<string, string> = {};

    if (!displayName.trim() || displayName.trim().length < DISPLAY_NAME_MIN) {
      newErrors.displayName = `Display name must be at least ${DISPLAY_NAME_MIN} characters`;
    }
    if (displayName.trim().length > DISPLAY_NAME_MAX) {
      newErrors.displayName = `Display name cannot exceed ${DISPLAY_NAME_MAX} characters`;
    }

    // Date of birth only required for creation
    if (!isEditMode) {
      if (!dateOfBirth.trim()) {
        newErrors.dateOfBirth = 'Date of birth is required';
      } else {
        // Validate format YYYY-MM-DD
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(dateOfBirth.trim())) {
          newErrors.dateOfBirth = 'Use format: YYYY-MM-DD';
        } else {
          // Validate 18+
          const birth = new Date(dateOfBirth.trim());
          const today = new Date();
          let age = today.getFullYear() - birth.getFullYear();
          const monthDiff = today.getMonth() - birth.getMonth();
          if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
            age--;
          }
          if (age < 18) {
            newErrors.dateOfBirth = 'You must be at least 18 years old';
          }
          if (isNaN(birth.getTime())) {
            newErrors.dateOfBirth = 'Invalid date';
          }
        }
      }
    }

    if (bio.length > BIO_MAX_LENGTH) {
      newErrors.bio = `Bio cannot exceed ${BIO_MAX_LENGTH} characters`;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [displayName, dateOfBirth, bio, isEditMode]);

  const handleSave = async () => {
    if (!validate()) return;

    setIsLoading(true);
    try {
      if (isEditMode) {
        const data: UpdateProfileData = {
          displayName: displayName.trim(),
          ...(gender.trim() && { gender: gender.trim() }),
          bio: bio.trim(),
          datingMode,
        };
        await profileApi.updateProfile(data);
      } else {
        const data: CreateProfileData = {
          displayName: displayName.trim(),
          dateOfBirth: dateOfBirth.trim(),
          ...(gender.trim() && { gender: gender.trim() }),
          ...(bio.trim() && { bio: bio.trim() }),
          datingMode,
        };
        await profileApi.createProfile(data);
        // Stay in the flow: at least one photo is required before leaving.
        setProfileCreated(true);
        return;
      }

      navigation.goBack();
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        (isEditMode ? 'Could not update profile.' : 'Could not create profile.');
      Alert.alert('Error', Array.isArray(message) ? message.join('\n') : message);
    } finally {
      setIsLoading(false);
    }
  };

  // Leaving without a photo is allowed (uploads can fail, the user may be offline);
  // the Discover tab enforces the photo rule, so nobody is trapped in this modal.
  const hasPhoto = photoManager.photos.length > 0;

  if (profileCreated) {
    return (
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerSpacer} />
          <Text style={styles.title}>Add photos</Text>
          <View style={styles.headerSpacer} />
        </View>
        <Text style={styles.subtitle}>
          Add at least one photo to start discovering (up to 6)
        </Text>
        <PhotoManager manager={photoManager} />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ disabled: photoManager.isBusy }}
          style={[styles.saveButton, photoManager.isBusy && styles.saveButtonDisabled]}
          onPress={() => navigation.goBack()}
          disabled={photoManager.isBusy}
        >
          <Text style={styles.saveButtonText}>
            {hasPhoto ? 'Finish' : "I'll add photos later"}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  if (isFetching) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} onPress={() => navigation.goBack()} style={styles.backButton}>
            <Text style={styles.backText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.title}>
            {isEditMode ? 'Edit Profile' : 'Create Profile'}
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        {!isEditMode && (
          <Text style={styles.subtitle}>
            Tell us about yourself to start syncing
          </Text>
        )}

        {/* Photos - edit mode only (a profile must exist first) */}
        {isEditMode && (
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Photos</Text>
            <PhotoManager manager={photoManager} />
          </View>
        )}

        {/* Display Name */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Display Name *</Text>
          <TextInput
            accessibilityLabel="Display name"
            style={[styles.input, errors.displayName && styles.inputError]}
            value={displayName}
            onChangeText={(text) => {
              setDisplayName(text);
              if (errors.displayName) setErrors((prev) => ({ ...prev, displayName: '' }));
            }}
            placeholder="How others will see you"
            placeholderTextColor={COLORS.textMuted}
            maxLength={DISPLAY_NAME_MAX}
            autoCapitalize="words"
          />
          {errors.displayName ? (
            <Text style={styles.errorText}>{errors.displayName}</Text>
          ) : null}
        </View>

        {/* Date of Birth — only for creation */}
        {!isEditMode && (
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Date of Birth *</Text>
            <TextInput
              accessibilityLabel="Date of birth"
              style={[styles.input, errors.dateOfBirth && styles.inputError]}
              value={dateOfBirth}
              onChangeText={(text) => {
                setDateOfBirth(text);
                if (errors.dateOfBirth) setErrors((prev) => ({ ...prev, dateOfBirth: '' }));
              }}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="numbers-and-punctuation"
              maxLength={10}
            />
            {errors.dateOfBirth ? (
              <Text style={styles.errorText}>{errors.dateOfBirth}</Text>
            ) : null}
          </View>
        )}

        {/* Gender */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Gender</Text>
          <TextInput
            accessibilityLabel="Gender"
            style={styles.input}
            value={gender}
            onChangeText={setGender}
            placeholder="How you identify"
            placeholderTextColor={COLORS.textMuted}
            maxLength={50}
          />
        </View>

        {/* Bio */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Bio</Text>
          <TextInput
            accessibilityLabel="Bio"
            style={[styles.input, styles.bioInput, errors.bio && styles.inputError]}
            value={bio}
            onChangeText={(text) => {
              setBio(text);
              if (errors.bio) setErrors((prev) => ({ ...prev, bio: '' }));
            }}
            placeholder="Tell people what makes you, you"
            placeholderTextColor={COLORS.textMuted}
            multiline
            numberOfLines={4}
            maxLength={BIO_MAX_LENGTH}
            textAlignVertical="top"
          />
          <Text style={[styles.charCount, bio.length > BIO_MAX_LENGTH - 50 && styles.charCountWarn]}>
            {bio.length}/{BIO_MAX_LENGTH}
          </Text>
          {errors.bio ? (
            <Text style={styles.errorText}>{errors.bio}</Text>
          ) : null}
        </View>

        {/* Dating Mode */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Looking for</Text>
          <View style={styles.chipContainer}>
            {INTENTION_OPTIONS.map((option) => (
              <TouchableOpacity
                accessibilityRole="radio"
                accessibilityState={{ checked: datingMode === option.value }}
                key={option.value}
                style={[
                  styles.chip,
                  datingMode === option.value && {
                    backgroundColor: option.config.bgColor,
                    borderColor: option.config.color,
                  },
                ]}
                onPress={() => setDatingMode(option.value)}
              >
                <Text style={styles.chipIcon}>{option.config.icon}</Text>
                <Text
                  style={[
                    styles.chipText,
                    datingMode === option.value && { color: option.config.color },
                  ]}
                >
                  {option.config.shortLabel}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Save Button */}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ disabled: isLoading, busy: isLoading }}
          style={[styles.saveButton, isLoading && styles.saveButtonDisabled]}
          onPress={handleSave}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color={COLORS.textPrimary} />
          ) : (
            <Text style={styles.saveButtonText}>
              {isEditMode ? 'Save Changes' : 'Create Profile'}
            </Text>
          )}
        </TouchableOpacity>

        {/* Bottom spacer */}
        <View style={{ height: SPACING.xxl }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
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
    marginTop: SPACING.md,
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.xl,
    marginBottom: SPACING.md,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backText: {
    fontSize: 20,
    color: COLORS.textPrimary,
  },
  title: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  headerSpacer: {
    width: 40,
  },
  subtitle: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: SPACING.xl,
  },
  fieldGroup: {
    marginBottom: SPACING.lg,
  },
  label: {
    fontSize: FONT_SIZES.sm,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: SPACING.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.md,
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  inputError: {
    borderColor: COLORS.error,
  },
  bioInput: {
    minHeight: 100,
    paddingTop: SPACING.md,
  },
  charCount: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    textAlign: 'right',
    marginTop: SPACING.xs,
  },
  charCountWarn: {
    color: COLORS.warning,
  },
  errorText: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.error,
    marginTop: SPACING.xs,
  },
  chipContainer: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  chip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.xs,
  },
  chipSelected: {
    backgroundColor: COLORS.primaryDark,
    borderColor: COLORS.primary,
  },
  chipIcon: {
    fontSize: 18,
  },
  chipText: {
    fontSize: FONT_SIZES.sm,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  chipTextSelected: {
    color: COLORS.textPrimary,
  },
  saveButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    padding: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.lg,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
});

export default EditProfileScreen;
