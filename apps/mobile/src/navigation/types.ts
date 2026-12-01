/**
 * Navigation Type Definitions
 * Updated for R1: Auth Overhaul + Progressive Onboarding
 */

import type { EditProfileParams } from '../features/editProfile/editor/anchors';
import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  /** Read from the Welcome screen before an account exists. */
  Terms: undefined;
  Privacy: undefined;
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
  /** `focus` (T-160) scrolls the editor to a row or section and flashes it. */
  EditProfile: EditProfileParams | undefined;
  EditPrompts: undefined;
  /** Profile completeness checklist (T-116). */
  ProfileCompleteness: undefined;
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
