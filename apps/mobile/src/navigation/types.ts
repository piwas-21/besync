/**
 * Navigation Type Definitions
 * Updated for R1: Auth Overhaul + Progressive Onboarding
 */

import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  Onboarding: undefined;
};

export type OnboardingStepParamList = {
  NameStep: undefined;
  BirthdayStep: undefined;
  GenderStep: undefined;
  IntentionStep: undefined;
  BioStep: undefined;
  PhotoStep: undefined;
  CompletionStep: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Discover: undefined;
  Chat: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  Auth: undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  Vault: undefined;
  EditProfile: { mode?: 'create' | 'edit' } | undefined;
  EditPrompts: undefined;
  Verification: undefined;
  Settings: undefined;
  BlockedUsers: undefined;
  SyncSignals: undefined;
  Premium: undefined;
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
