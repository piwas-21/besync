/**
 * API exports
 */

export { default as apiClient } from './client';

export { authApi } from './auth';
export type { LoginCredentials, RegisterData, AuthResponse, User } from './auth';

export { chatApi } from './chat';
export type { Conversation, Message, SendMessageData } from './chat';

export { vaultApi } from './vault';
export type { Dealbreakers, VaultResponse, PhysicalPreferences, LifestylePreferences, ValuesPreferences } from './vault';

export { notificationsApi } from './notifications';
export type { NotificationPreferences, DevicePlatform } from './notifications';

export { safetyApi } from './safety';
export type { ReportReason, BlockResponse, BlockedUser, CreateReportData, ReportResponse } from './safety';

export { profileApi } from './profile';
export type { Profile, ProfilePhoto, PublicProfile, PublicProfilePrompt, CreateProfileData, UpdateProfileData } from './profile';

export { subscriptionApi, getSubscriptionErrorMessage } from './subscription';
export type { SubscriptionStatus } from './subscription';

export { syncSignalApi } from './syncSignal';
export type { SendSyncSignalResponse, ReceivedSyncSignal, RemainingSyncSignals } from './syncSignal';

export { promptsApi } from './prompts';
export type { Prompt, PromptCategory, ProfilePrompt, PromptsResponse, PromptCategoryGroup, CreateProfilePromptData, UpdateProfilePromptData } from './prompts';
