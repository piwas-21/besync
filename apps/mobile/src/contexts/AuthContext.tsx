/**
 * BeSync Auth Context
 * Global authentication state management
 */

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode } from 'react';
import { disconnectChatSocket } from '../services/chatSocket';
import { setMonitoringUser, clearMonitoringUser } from '../services/monitoring';
import { loginPurchases, logoutPurchases } from '../services/purchases';
import { registerPushToken, unregisterPushToken } from '../services/notifications';
import { syncDeviceTimezone } from '../services/timezoneSync';
import { setSocialNonceOwner } from '../services/socialAuth';
import { resetAnalytics, syncAnalyticsConsent } from '../services/analytics';
import { clearBlockedUsers } from '../services/safetyEvents';
import authApi, {
  User,
  LoginCredentials,
  RegisterData,
  AuthResponse,
  SocialLoginData,
  SocialAuthResponse,
} from '../api/auth';
import { onSessionEnded } from '../api/sessionEvents';
import { setDetailsQueueOwner } from '../features/profileDetails/edit/detailsQueueOwner';
import { useClearDismissalsOnSignOut } from '../features/completeness/useClearDismissalsOnSignOut';
import { useClearFiltersOnSignOut } from '../features/discover/filters/useClearFiltersOnSignOut';

interface AuthContextType {
  user: User | null;
  /** True only while the stored session is restored at app start (the navigator shows a spinner). */
  isRestoring: boolean;
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<AuthResponse>;
  register: (data: RegisterData) => Promise<AuthResponse>;
  socialLogin: (data: SocialLoginData) => Promise<SocialAuthResponse>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);

  // The server refused to renew the session (REST client or chat socket): sign out in the UI.
  useEffect(() => onSessionEnded(() => setUser(null)), []);

  // Keep the crash-report user context in sync with the session (id only, no email).
  // Covers login, register, session restore, refresh and logout / 401.
  const userId = user?.id;
  useEffect(() => {
    if (userId) setMonitoringUser(String(userId));
    else clearMonitoringUser();
  }, [userId]);

  // Link/delete nonces are bound to one account: drop them on logout, deletion and user switch.
  useEffect(() => {
    setSocialNonceOwner(userId ?? null);
  }, [userId]);

  // RevenueCat app user id = our user id (login, register, session restore); logOut on logout / 401.
  useEffect(() => {
    if (userId) void loginPurchases(String(userId));
    else void logoutPurchases();
  }, [userId]);

  // Analytics: identify by user id only, and only if the server holds an analytics consent;
  // logout / 401 stops and resets the SDK.
  useEffect(() => {
    if (userId) void syncAnalyticsConsent(String(userId));
    else resetAnalytics();
  }, [userId]);

  // The Discover filter overrides belong to one account: dropped on logout, 401, deletion and user switch.
  useClearFiltersOnSignOut(userId === undefined ? undefined : String(userId));

  // The profile nudge's "Not now" map belongs to one account too (and the old device-wide key goes).
  useClearDismissalsOnSignOut(userId === undefined ? undefined : String(userId));

  // Queued onboarding details PATCHes belong to one account: dropped on logout, 401 and user switch.
  useEffect(() => {
    setDetailsQueueOwner(userId === undefined ? null : String(userId));
  }, [userId]);

  // The in-memory block cache belongs to one account: reset it whenever the user changes.
  useEffect(() => {
    clearBlockedUsers();
  }, [userId]);

  // Push: register this device after login / register / session restore. Does nothing
  // until the user has allowed notifications (permission is asked in context, not here)
  // and never throws.
  useEffect(() => {
    if (userId) void registerPushToken();
  }, [userId]);

  // Timezone (T-197): once per session, tell the server where this device is, so the daily like
  // allowance resets at the person's own midnight. Best effort, never throws.
  useEffect(() => {
    if (userId) void syncDeviceTimezone();
  }, [userId]);

  // Check for existing session on mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const hasToken = await authApi.hasStoredToken();
        if (hasToken) {
          const currentUser = await authApi.getCurrentUser();
          setUser(currentUser);
        }
      } catch {
        // Token expired or invalid
        setUser(null);
      } finally {
        setIsRestoring(false);
      }
    };

    void checkAuth();
  }, []);

  const login = useCallback(async (credentials: LoginCredentials): Promise<AuthResponse> => {
    // No global busy flag: the screen that calls this owns its busy and error state
    const response = await authApi.login(credentials);
    setUser(response.user);
    return response;
  }, []);

  const register = useCallback(async (data: RegisterData): Promise<AuthResponse> => {
    const response = await authApi.register(data);
    setUser(response.user);
    return response;
  }, []);

  // Google / Apple: authApi.socialLogin stores the tokens atomically (same helper as login),
  // then the session is set exactly like a password login.
  const socialLogin = useCallback(async (data: SocialLoginData): Promise<SocialAuthResponse> => {
    const response = await authApi.socialLogin(data);
    setUser(response.user);
    return response;
  }, []);

  const logout = useCallback(async () => {
    disconnectChatSocket();
    // Stop pushes to this device. Awaited BEFORE authApi.logout(), which invalidates
    // the JWT the DELETE needs. The request has its own 5 s timeout; if it fails the
    // token stays "pending unregister" and is retried at the next login / app start.
    await unregisterPushToken();
    await authApi.logout();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const currentUser = await authApi.getCurrentUser();
      setUser(currentUser);
    } catch (error) {
      // Only an auth failure ends the session; a network blip keeps the current user.
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 401) setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      isRestoring,
      isAuthenticated: !!user,
      login,
      register,
      socialLogin,
      logout,
      refreshUser,
    }),
    [user, isRestoring, login, register, socialLogin, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
