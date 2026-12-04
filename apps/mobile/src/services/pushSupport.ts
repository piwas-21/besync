/**
 * Push support and permission (Expo push)
 *
 * Whether push can work in this build/device, and the OS permission. Re-exported by
 * ./notifications, which owns token registration; import from there.
 */

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import type { DevicePlatform } from '../api/notifications';

export type PushPermission = 'granted' | 'denied' | 'undetermined';

let loggedSkipReason = false;
export function logSkipOnce(reason: string): void {
  if (!__DEV__ || loggedSkipReason) return;
  loggedSkipReason = true;
  console.warn(`[push] ${reason}`);
}

export function currentPlatform(): DevicePlatform | null {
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
