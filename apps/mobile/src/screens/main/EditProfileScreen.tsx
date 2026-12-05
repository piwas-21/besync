// design: tokens-only
/**
 * BeSync Edit Profile Screen
 *
 * A thin route wrapper around the profile editor in src/features/editProfile. A profile is created
 * in Onboarding (T-220), so this screen only ever edits one.
 */

import React from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../navigation/types';
import { ProfileEditor } from '../../features/editProfile/editor/ProfileEditor';

type EditProfileRouteProp = RouteProp<RootStackParamList, 'EditProfile'>;

export const EditProfileScreen: React.FC = () => {
  const route = useRoute<EditProfileRouteProp>();
  return <ProfileEditor params={route.params ?? { mode: 'edit' }} />;
};
