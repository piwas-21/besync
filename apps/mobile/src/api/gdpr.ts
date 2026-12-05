/**
 * GDPR API Client
 *
 * Mobile API client for GDPR compliance endpoints.
 * Maps to backend: GET /gdpr/data, POST /gdpr/export, POST /gdpr/consent, POST /gdpr/delete
 */

import apiClient from './client';

export interface ConsentData {
  privacyPolicy: boolean;
  termsOfService: boolean;
  dataProcessing: boolean;
  marketingEmails?: boolean;
}

export interface ConsentStatus {
  granted: boolean;
  version: string;
  recordedAt: string;
}

/** Latest stored answer per consent type; null = never answered. */
export interface ConsentState {
  privacyPolicy: ConsentStatus | null;
  termsOfService: ConsentStatus | null;
  dataProcessing: ConsentStatus | null;
  marketingEmails: ConsentStatus | null;
  analytics: ConsentStatus | null;
}

export interface DataExportResponse {
  requestId: string;
  status: 'QUEUED' | 'PROCESSING' | 'READY' | 'EXPIRED';
  estimatedReadyAt: string;
}

/**
 * Proof of recent authentication, required to delete an account: the current password, or (for an
 * account that only signs in with Google/Apple) a fresh ID token of the linked provider.
 */
export interface DeletionProof {
  /** Accounts that have a password: the current password (a social token is refused). */
  password?: string;
  /** Social-only accounts (user.hasPassword === false): provider of the fresh ID token below. */
  socialProvider?: 'google' | 'apple';
  /** ID token from a provider sign-in completed seconds ago (the server accepts at most 5 minutes). */
  idToken?: string;
  /** Server-issued nonce (purpose 'delete') the provider put in the token. */
  nonce?: string;
}

export interface DeletionResponse {
  success: boolean;
  scheduledAt: string;
  completionDate: string;
  message: string;
}

export const gdprApi = {
  /**
   * Get all personal data (GDPR Art. 15)
   */
  getPersonalData: async (): Promise<Record<string, unknown>> => {
    const response = await apiClient.get('/gdpr/data');
    return response.data;
  },

  /**
   * Request data export (GDPR Art. 20)
   */
  requestExport: async (): Promise<DataExportResponse> => {
    const response = await apiClient.post<DataExportResponse>('/gdpr/export');
    return response.data;
  },

  /**
   * Record consent (GDPR Art. 7)
   */
  recordConsent: async (consent: ConsentData): Promise<{ success: boolean; consentedAt: string }> => {
    const response = await apiClient.post('/gdpr/consent', consent);
    return response.data;
  },

  /**
   * Current consent per type (GDPR Art. 7)
   */
  getConsent: async (): Promise<ConsentState> => {
    const response = await apiClient.get<ConsentState>('/gdpr/consent');
    return response.data;
  },

  /**
   * Record the product-analytics answer only (opt-in; the other consent types are untouched).
   */
  recordAnalyticsConsent: async (granted: boolean): Promise<{ success: boolean }> => {
    const response = await apiClient.post('/gdpr/consent', { analytics: granted });
    return response.data;
  },

  /**
   * Request account deletion (GDPR Art. 17). The server answers 401/403 for a wrong or missing
   * proof and 429 after too many wrong attempts.
   */
  requestDeletion: async (proof: DeletionProof): Promise<DeletionResponse> => {
    const response = await apiClient.post<DeletionResponse>('/gdpr/delete', proof);
    return response.data;
  },
};

export default gdprApi;
