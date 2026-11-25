/**
 * Navigation ref
 * Lets code outside a screen (e.g. a tapped push notification) navigate.
 */

import { createNavigationContainerRef } from '@react-navigation/native';
import { RootStackParamList } from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();
