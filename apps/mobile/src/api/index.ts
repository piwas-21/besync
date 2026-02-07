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

export { profileApi } from './profile';
export type { Profile, ProfilePhoto, CreateProfileData, UpdateProfileData } from './profile';
