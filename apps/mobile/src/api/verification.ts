/**
 * BeSync Verification API
 * Phone OTP (phone.controller.ts) and selfie / Soul Verification
 * (soul-verification.controller.ts).
 */

import apiClient from './client';

export type OtpChannel = 'sms' | 'whatsapp';

/** Verification flags returned on the user object by GET /auth/me. */
export interface VerificationFlags {
  phoneVerified?: boolean;
  photoVerified?: boolean;
  soulIdVerified?: boolean;
}

export interface OtpSentResponse {
  id: string;
  status: string;
  channel: OtpChannel;
  message: string;
}

export interface OtpVerifyResponse {
  success: boolean;
  status: string;
  error?: string;
}

export interface VerificationRequest {
  id: string;
  status: string;
  expiresAt: string;
  message: string;
}

export interface SelfieResult {
  id: string;
  status: string;
  verified: boolean;
  reason?: string;
  badge?: string;
}

export interface VerificationStatus {
  id: string;
  status: string;
  isVerified: boolean;
}

export const verificationApi = {
  sendOtp: async (phoneNumber: string, channel: OtpChannel): Promise<OtpSentResponse> => {
    const response = await apiClient.post<OtpSentResponse>('/phone/send-otp', {
      phoneNumber,
      channel,
    });
    return response.data;
  },

  verifyOtp: async (verificationId: string, code: string): Promise<OtpVerifyResponse> => {
    const response = await apiClient.post<OtpVerifyResponse>('/phone/verify', {
      verificationId,
      code,
    });
    return response.data;
  },

  initiateSelfie: async (): Promise<VerificationRequest> => {
    const response = await apiClient.post<VerificationRequest>('/verification/initiate', {});
    return response.data;
  },

  uploadSelfie: async (requestId: string, fileUri: string): Promise<SelfieResult> => {
    const form = new FormData();
    form.append('requestId', requestId);
    // React Native FormData accepts a { uri, name, type } file descriptor.
    form.append('selfie', { uri: fileUri, name: 'selfie.jpg', type: 'image/jpeg' } as unknown as Blob);
    const response = await apiClient.post<SelfieResult>('/verification/upload-selfie', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  getSelfieStatus: async (): Promise<VerificationStatus> => {
    const response = await apiClient.get<VerificationStatus>('/verification/status');
    return response.data;
  },
};

export default verificationApi;
