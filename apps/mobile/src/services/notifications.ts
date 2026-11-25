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
import * as Device from 'expo-device';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import { storage } from '../utils/storage';
import { notificationsApi, DevicePlatform } from '../api/notifications';

export type PushPermission = 'granted' | 'denied' | 'undetermined';

const TOKEN_KEY = 'besync_push_token';
const PROMPT_SEEN_KEY = 'besync_push_prompt_seen';
// Must match the channelId core-api sends (and app.json's defaultChannel).
const ANDROID_CHANNEL_ID = 'default';

// Show pushes that arrive while the app is open (the server already skips the
// push when the recipient is inside that conversation).
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
} catch (error) {
  if (__DEV__) console.warn('[push] could not set the notification handler:', error);
}

let loggedSkipReason = false;
function logSkipOnce(reason: string): void {
  if (!__DEV__ || loggedSkipReason) return;
  loggedSkipReason = true;
  console.warn(`[push] ${reason}`);
}

function currentPlatform(): DevicePlatform | null {
  return Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null;
}

/** EAS projectId from app config (`eas init` sets extra.eas.projectId), if any. */
export function getProjectId(): string | null {
  const id = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/** Why push cannot work in this build/device, or null when it can. */
export function getPushUnsupportedReason(): string | null {
  if (!currentPlatform()) return 'Push notifications are only available on iOS and Android.';
  if (!Device.isDevice) return 'Push notifications need a physical device.';
  if (
    Platform.OS === 'android' &&
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  ) {
    return 'Remote push is not available in Expo Go on Android; use a development build.';
  }
  if (!getProjectId()) {
    return 'No EAS projectId in the app config (run `eas init`); push registration skipped.';
  }
  return null;
}

export function isPushSupported(): boolean {
  return getPushUnsupportedReason() === null;
}

export async function getPushPermission(): Promise<PushPermission> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted' || status === 'denied' ? status : 'undetermined';
  } catch {
    return 'undetermined';
  }
}

/** Ask the OS for permission. Never prompts when push cannot work in this build. */
export async function requestPushPermission(): Promise<boolean> {
  const reason = getPushUnsupportedReason();
  if (reason) {
    logSkipOnce(reason);
    return false;
  }
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.status === 'granted') return true;
    if (current.status === 'denied' && !current.canAskAgain) return false;
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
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

/**
 * Register this device with core-api if push works here and permission is already
 * granted. Does not prompt. Returns the token, or null when nothing was registered.
 */
export async function registerPushToken(): Promise<string | null> {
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
    await storage.setItem(TOKEN_KEY, token);
    return token;
  } catch (error) {
    if (__DEV__) console.warn('[push] could not register the device token:', error);
    return null;
  }
}

/**
 * Remove this device's token from core-api. Call BEFORE the auth token is cleared
 * (the DELETE needs it). Best effort: never throws.
 */
export async function unregisterPushToken(): Promise<void> {
  try {
    const token = await storage.getItem(TOKEN_KEY);
    if (!token) return;
    try {
      await notificationsApi.unregisterDevice(token);
    } finally {
      await storage.deleteItem(TOKEN_KEY);
    }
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

export const notificationService = {
  getPushPermission,
  requestPushPermission,
  registerPushToken,
  unregisterPushToken,
  isPushSupported,
};

export default notificationService;
