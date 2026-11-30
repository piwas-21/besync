/**
 * Navigation Type Definitions
 * Updated for R1: Auth Overhaul + Progressive Onboarding
 */

import type { DetailsSectionKey } from '../features/profileDetails/edit/sections';
import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
};

export type MainTabParamList = {
  Discover: undefined;
  Likes: undefined;
  Chat: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  Auth: undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  Vault: undefined;
  EditProfile: { mode?: 'create' | 'edit' } | undefined;
  EditPrompts: undefined;
  /** Profile completeness checklist (T-116). */
  ProfileCompleteness: undefined;
  /** Profile details v1 (T-115): height, job, interests and more. */
  DetailsEdit: { section?: DetailsSectionKey } | undefined;
  /** Religion and politics, behind the GDPR art. 9 consent step. */
  SensitiveDetails: undefined;
  Verification: undefined;
  Settings: undefined;
  BlockedUsers: undefined;
  SyncSignals: undefined;
  Premium: undefined;
  HelpSafety: undefined;
  /** Profile setup after sign-in; opened once per session by the needs-profile gate. */
  Onboarding: undefined;
  Terms: undefined;
  Privacy: undefined;
  PublicProfile: { userId: string };
  ChatThread: {
    conversationId: string;
    otherUserId?: string | null;
    otherUserName: string;
    otherUserPhotoUrl?: string | null;
  };
};
