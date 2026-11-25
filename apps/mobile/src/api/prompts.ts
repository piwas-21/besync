/**
 * BeSync Prompts API Service
 * Rich Profile Prompts endpoints (F1)
 */

import apiClient from './client';
import type { PublicProfilePrompt } from './profile';

// Types
export interface Prompt {
  id: string;
  text: string;
  category: PromptCategory;
  sortOrder: number;
  isActive: boolean;
}

export type PromptCategory =
  | 'LIGHT_FUN'
  | 'INTENTIONS'
  | 'LIFESTYLE'
  | 'VALUES_BELIEFS'
  | 'SOUL_WINDOW';

export interface PromptCategoryGroup {
  category: PromptCategory;
  label: string;
  emoji: string;
  prompts: Prompt[];
}

export interface PromptsResponse {
  total: number;
  categories: PromptCategoryGroup[];
}

export interface ProfilePrompt {
  id: string;
  profileId: string;
  promptId: string;
  answer: string;
  order: number;
  prompt: {
    id: string;
    text: string;
    category: PromptCategory;
  };
  createdAt: string;
  updatedAt: string;
}

export interface CreateProfilePromptData {
  promptId: string;
  answer: string;
  order: number;
}

export interface UpdateProfilePromptData {
  answer: string;
}

// Prompts API Functions
export const promptsApi = {
  /**
   * Get all active prompts grouped by category
   */
  getAllPrompts: async (): Promise<PromptsResponse> => {
    const response = await apiClient.get<PromptsResponse>('/prompts');
    return response.data;
  },

  /**
   * Get my prompt answers
   */
  getMyPrompts: async (): Promise<ProfilePrompt[]> => {
    const response = await apiClient.get<ProfilePrompt[]>(
      '/profiles/me/prompts',
    );
    return response.data;
  },

  /**
   * Get another user's prompt answers (public view: no profile/prompt ids or
   * timestamps). Accepts a profile ID or user ID; 404 when the user is missing,
   * inactive or blocked (either direction).
   */
  getProfilePrompts: async (profileId: string): Promise<PublicProfilePrompt[]> => {
    const response = await apiClient.get<PublicProfilePrompt[]>(
      `/profiles/${profileId}/prompts`,
    );
    return response.data;
  },

  /**
   * Add or update a prompt answer (max 3)
   */
  savePromptAnswer: async (
    data: CreateProfilePromptData,
  ): Promise<ProfilePrompt> => {
    const response = await apiClient.post<ProfilePrompt>(
      '/profiles/me/prompts',
      data,
    );
    return response.data;
  },

  /**
   * Update answer text at a position
   */
  updatePromptAnswer: async (
    order: number,
    data: UpdateProfilePromptData,
  ): Promise<ProfilePrompt> => {
    const response = await apiClient.patch<ProfilePrompt>(
      `/profiles/me/prompts/${order}`,
      data,
    );
    return response.data;
  },

  /**
   * Remove a prompt answer
   */
  removePromptAnswer: async (order: number): Promise<void> => {
    await apiClient.delete(`/profiles/me/prompts/${order}`);
  },
};

export default promptsApi;
