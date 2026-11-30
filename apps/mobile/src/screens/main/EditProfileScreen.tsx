// design: tokens-only
/**
 * BeSync Edit Profile Screen
 *
 * A thin router. Without an existing profile (create mode) it shows the create flow; with one
 * (edit mode) the profile editor. Both live in src/features/editProfile.
 */

import React from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../navigation/types';
import { CreateProfileFlow } from '../../features/editProfile/create/CreateProfileFlow';
import { ProfileEditor } from '../../features/editProfile/editor/ProfileEditor';

type EditProfileRouteProp = RouteProp<RootStackParamList, 'EditProfile'>;

export const EditProfileScreen: React.FC = () => {
  const route = useRoute<EditProfileRouteProp>();
  return route.params?.mode === 'edit' ? <ProfileEditor params={route.params} /> : <CreateProfileFlow />;
};
