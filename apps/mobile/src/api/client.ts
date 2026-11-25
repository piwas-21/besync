/**
 * BeSync API Client
 * Axios instance with auth interceptors
 */

import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { disconnectChatSocket } from '../services/chatSocket';
import { markTokenPendingUnregister } from '../services/pushTokenStore';
import { storage } from '../utils/storage';
import { API_BASE_URL, AUTH_TOKEN_KEY } from '../constants';

// Create axios instance
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - add auth token
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = await storage.getItem(AUTH_TOKEN_KEY);
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

// Response interceptor - handle 401 (token expired/invalid)
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    // If 401, clear token (session expired)
    if (error.response?.status === 401) {
      disconnectChatSocket();
      // No request can succeed any more, so the push token cannot be deleted now:
      // keep it as "pending unregister" for the next login / app start to retry.
      await markTokenPendingUnregister();
      await storage.deleteItem(AUTH_TOKEN_KEY);
    }
    
    return Promise.reject(error);
  }
);

export default apiClient;
