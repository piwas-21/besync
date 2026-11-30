import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { profileApi, type CreateProfileData } from '../../../api';
import type { DatingMode } from '../../../constants/intentionBadge';
import { t } from '../../../i18n';
import { serverMessage } from '../fields/useProfileFields';
import { validateProfileForm, type ProfileFormErrors } from '../validateProfileForm';

export type CreateTextField = 'displayName' | 'dateOfBirth' | 'bio';

/** Form state and the one POST of creating a profile; photos come next (profileCreated). */
export function useCreateProfile() {
  const [profileCreated, setProfileCreated] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [bio, setBio] = useState('');
  const [datingMode, setDatingMode] = useState<DatingMode>('OPEN_TO_EITHER');
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<ProfileFormErrors>({});

  /** Sets a text field and clears that field's message, if it had one. */
  const setField = useCallback((field: CreateTextField, value: string) => {
    if (field === 'displayName') setDisplayName(value);
    else if (field === 'dateOfBirth') setDateOfBirth(value);
    else setBio(value);
    setErrors((prev) => (prev[field] ? { ...prev, [field]: '' } : prev));
  }, []);

  const handleCreate = async () => {
    const found = validateProfileForm({ displayName, dateOfBirth, bio, isEditMode: false });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setIsLoading(true);
    try {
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
    } catch (error: unknown) {
      Alert.alert(t('common.error'), serverMessage(error) ?? t('editProfile.createFailed'));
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
    errors,
    setField,
    handleCreate,
  };
}
