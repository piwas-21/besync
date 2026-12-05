/**
 * Push Notifications Service (Expo push)
 *
 * Permission, Expo push token and device registration with core-api.
 *
 * Rules (T-006):
 * - Only NEW_MATCH and NEW_MESSAGE exist; no marketing pushes.
 * - Permission is asked in context (see useNotifications.askInContext), never at app start.
 * - Getting a token needs an EAS projectId (`eas init` writes it to app config as
 *   extra.eas.projectId). Without it, in Expo Go on Android, on a simulator or on web,
 *   registration is skipped quietly: nothing here throws.
 */

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { storage } from '../utils/storage';
import { notificationsApi } from '../api/notifications';
import {
  clearPendingUnregisterToken,
  getPendingUnregisterToken,
  getRegisteredToken,
  markTokenPendingUnregister,
  saveRegisteredToken,
} from './pushTokenStore';
import {
  currentPlatform,
  getProjectId,
  getPushPermission,
  getPushUnsupportedReason,
  isPushSupported,
  logSkipOnce,
} from './pushSupport';

export type { PushPermission } from './pushSupport';
export {
  getProjectId,
  getPushPermission,
  getPushUnsupportedReason,
  isPushSupported,
  requestPushPermission,
} from './pushSupport';

const PROMPT_SEEN_KEY = 'besync_push_prompt_seen';
// Must match the channelId core-api sends (and app.json's defaultChannel).
const ANDROID_CHANNEL_ID = 'default';

// Show pushes that arrive while the app is open (the server already skips the
// push when the recipient is inside that conversation).
try {
  Notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
  });
} catch (error) {
  if (__DEV__) console.warn('[push] could not set the notification handler:', error);
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'Matches and messages',
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#6366F1',
  });
}

async function fetchExpoPushToken(projectId: string): Promise<string | null> {
  try {
    await ensureAndroidChannel();
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return data;
  } catch (error) {
    if (__DEV__) console.warn('[push] could not get an Expo push token:', error);
    return null;
  }
}

/** Bounded so signing out cannot hang on a bad network. */
const UNREGISTER_TIMEOUT_MS = 5000;

/** The server no longer has the token: deleted now (2xx) or never there (404). */
async function deleteTokenOnServer(token: string): Promise<boolean> {
  try {
    await notificationsApi.unregisterDevice(token, UNREGISTER_TIMEOUT_MS);
    return true;
  } catch (error) {
    return (error as { response?: { status?: number } })?.response?.status === 404;
  }
}

/**
 * Retry a delete that failed at logout (or that a forced 401 logout could not send).
 * Needs a valid session, so it runs from registerPushToken (after login / restore).
 * Best effort and it does NOT clear the pending marker: if the next user on this
 * device is someone else the unregister call is a no-op (own tokens only), so the old token is
 * only really gone once the new user's registration (the POST moves the token)
 * succeeds. registerPushToken clears the marker after that POST.
 * Returns the pending token (or null when none).
 */
async function retryPendingUnregister(): Promise<string | null> {
  const pending = await getPendingUnregisterToken();
  if (!pending) return null;
  await deleteTokenOnServer(pending);
  return pending;
}

/**
 * Register this device with core-api if push works here and permission is already
 * granted. Does not prompt. Returns the token, or null when nothing was registered.
 */
export async function registerPushToken(): Promise<string | null> {
  const pending = await retryPendingUnregister();

  const reason = getPushUnsupportedReason();
  if (reason) {
    logSkipOnce(reason);
    return null;
  }
  const platform = currentPlatform();
  const projectId = getProjectId();
  if (!platform || !projectId) return null;
  if ((await getPushPermission()) !== 'granted') return null;

  const token = await fetchExpoPushToken(projectId);
  if (!token) return null;

  try {
    await notificationsApi.registerDevice(token, platform);
    await saveRegisteredToken(token);
    // The old token is now deleted (same user) or moved to this user (POST upsert).
    if (pending) await clearPendingUnregisterToken();
    return token;
  } catch (error) {
    if (__DEV__) console.warn('[push] could not register the device token:', error);
    return null;
  }
}

/**
 * Remove this device's token from core-api. Call, and AWAIT, BEFORE authApi.logout()
 * (the unregister call needs the JWT). The token is dropped locally only after the server
 * confirms (2xx or 404); otherwise it stays "pending unregister" and is retried by the
 * next registerPushToken(). Never throws.
 */
export async function unregisterPushToken(): Promise<void> {
  try {
    const token = (await getRegisteredToken()) ?? (await getPendingUnregisterToken());
    if (!token) return;
    // Mark first so a crash or a failed request leaves a retry behind.
    await markTokenPendingUnregister();
    if (await deleteTokenOnServer(token)) await clearPendingUnregisterToken();
  } catch (error) {
    if (__DEV__) console.warn('[push] could not unregister the device token:', error);
  }
}

/** True when the in-context permission ask should be shown now. */
export async function shouldAskPermissionInContext(): Promise<boolean> {
  if (!isPushSupported()) return false;
  if ((await getPushPermission()) !== 'undetermined') return false;
  try {
    return (await storage.getItem(PROMPT_SEEN_KEY)) === null;
  } catch {
    return false;
  }
}

/** Remember that the ask was shown so we never nag (Settings stays available). */
export async function markPermissionPromptSeen(): Promise<void> {
  try {
    await storage.setItem(PROMPT_SEEN_KEY, '1');
  } catch {
    // not critical
  }
}
