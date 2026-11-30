import React from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { usePhotoManager } from '../../../hooks/usePhotoManager';
import { PhotosStep } from '../PhotosStep';
import { CreateProfileForm } from './CreateProfileForm';
import { useCreateProfile } from './useCreateProfile';

/** Creating a profile: the form first, then the photos step (the profile must exist before /photos). */
export function CreateProfileFlow() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'EditProfile'>>();
  const goBack = () => navigation.goBack();
  const photoManager = usePhotoManager({ autoLoad: false });
  const form = useCreateProfile();

  if (form.profileCreated) return <PhotosStep manager={photoManager} onDone={goBack} />;
  return <CreateProfileForm form={form} onClose={goBack} />;
}
