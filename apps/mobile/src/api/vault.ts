/**
 * BeSync Vault API Client
 *
 * Mobile API client for The Vault feature.
 * Handles encrypted dealbreaker storage.
 */

import apiClient from './client';

// Types
export interface PhysicalPreferences {
  minAge?: number;
  maxAge?: number;
  minHeight?: number;
  maxHeight?: number;
}

export interface LifestylePreferences {
  acceptSmokers?: boolean;
  acceptDrinkers?: boolean;
  acceptWithChildren?: boolean;
  acceptPetOwners?: boolean;
}

export interface ValuesPreferences {
  relationshipGoals?: string[];
  educationLevels?: string[];
}

export interface Dealbreakers {
  physical?: PhysicalPreferences;
  lifestyle?: LifestylePreferences;
  values?: ValuesPreferences;
}

export interface VaultResponse {
  id: string;
  userId: string;
  dealbreakers: Dealbreakers;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateVaultRequest {
  dealbreakers: Dealbreakers;
}

// API Functions
export const vaultApi = {
  /**
   * Get current user's vault (dealbreakers)
   */
  getVault: async (): Promise<VaultResponse | null> => {
    try {
      const response = await apiClient.get<VaultResponse>('/v1/vault');
      return response.data;
    } catch (error: unknown) {
      // 204 No Content means no vault exists yet
      if ((error as { response?: { status?: number } })?.response?.status === 404) {
        return null;
      }
      throw error;
    }
  },

  /**
   * Update vault dealbreakers
   */
  updateVault: async (dealbreakers: Dealbreakers): Promise<VaultResponse> => {
    const response = await apiClient.put<VaultResponse>('/v1/vault', {
      dealbreakers,
    });
    return response.data;
  },

  /**
   * Delete vault (clear all dealbreakers)
   */
  deleteVault: async (): Promise<void> => {
    await apiClient.delete('/v1/vault');
  },
};

export default vaultApi;
