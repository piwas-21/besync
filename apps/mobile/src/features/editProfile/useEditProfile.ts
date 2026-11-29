import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { profileApi, type CreateProfileData, type UpdateProfileData } from '../../api';
import type { DatingMode } from '../../constants/intentionBadge';
import { t } from '../../i18n';
import { validateProfileForm, type ProfileFormErrors } from './validateProfileForm';

export type ProfileTextField = 'displayName' | 'dateOfBirth' | 'bio';

interface Options {
  isEditMode: boolean;
  goBack: () => void;
}

/** Form state, profile load (edit mode) and save (create or update) of the profile screen. */
export function useEditProfile({ isEditMode, goBack }: Options) {
  const [profileCreated, setProfileCreated] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [bio, setBio] = useState('');
  const [datingMode, setDatingMode] = useState<DatingMode>('OPEN_TO_EITHER');
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(isEditMode);
  const [errors, setErrors] = useState<ProfileFormErrors>({});

  // Load existing profile data in edit mode
  useEffect(() => {
    if (!isEditMode) return;
    const loadProfile = async () => {
      try {
        setIsFetching(true);
        const profile = await profileApi.getMyProfile();
        setDisplayName(profile.displayName || '');
        setGender(profile.gender || '');
        setBio(profile.bio || '');
        setDatingMode((profile.datingMode as DatingMode) || 'OPEN_TO_EITHER');
        // dateOfBirth is not returned by the API (it becomes an age), so it stays empty in edit
        // mode and the backend does not update it unless it is provided.
      } catch {
        Alert.alert(t('common.error'), t('editProfile.loadFailed'));
        goBack();
      } finally {
        setIsFetching(false);
      }
    };
    void loadProfile();
    // goBack is a navigation callback: the load runs once per mode, as before.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditMode]);

  /** Sets a text field and clears that field's message, if it had one. */
  const setField = useCallback((field: ProfileTextField, value: string) => {
    if (field === 'displayName') setDisplayName(value);
    else if (field === 'dateOfBirth') setDateOfBirth(value);
    else setBio(value);
    setErrors((prev) => (prev[field] ? { ...prev, [field]: '' } : prev));
  }, []);

  const handleSave = async () => {
    const found = validateProfileForm({ displayName, dateOfBirth, bio, isEditMode });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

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
        // Stay in the flow: photos come next.
        setProfileCreated(true);
        return;
      }

      goBack();
    } catch (error: unknown) {
      const serverMessage = (error as { response?: { data?: { message?: string | string[] } } } | null)
        ?.response?.data?.message;
      const message =
        serverMessage || (isEditMode ? t('editProfile.updateFailed') : t('editProfile.createFailed'));
      Alert.alert(t('common.error'), Array.isArray(message) ? message.join('\n') : message);
    } finally {
      setIsLoading(false);
    }
  };

  return {
    profileCreated,
    displayName,
    dateOfBirth,
    gender,
    setGender,
    bio,
    datingMode,
    setDatingMode,
    isLoading,
    isFetching,
    errors,
    setField,
    handleSave,
  };
}
