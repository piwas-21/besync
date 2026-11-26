/**
 * App version headers and the "update required" signal (T-054).
 *
 * Every API request and the socket handshake carry the installed app version and platform so
 * the server can refuse versions below its minimum (HTTP 426 / code APP_UPDATE_REQUIRED).
 * `markUpdateRequired` flips an app-wide flag that RootNavigator renders as a blocking screen.
 * No imports from the client or the socket, so either can use it without a cycle.
 */

import { Platform } from 'react-native';
import Constants from 'expo-constants';

export const APP_UPDATE_REQUIRED_CODE = 'APP_UPDATE_REQUIRED';

export const getAppVersion = (): string | undefined =>
  Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? undefined;

/** Headers for REST requests (version omitted when unknown). */
export const appInfoHeaders = (): Record<string, string> => {
  const version = getAppVersion();
  return {
    ...(version ? { 'X-App-Version': version } : {}),
    'X-App-Platform': Platform.OS,
  };
};

/** Fields for the Socket.IO handshake `auth`. */
export const appInfoAuth = (): { appVersion?: string; appPlatform: string } => {
  const version = getAppVersion();
  return { ...(version ? { appVersion: version } : {}), appPlatform: Platform.OS };
};

/** True when the error data (socket handshake error, response body) carries the update code. */
export const isUpdateRequiredCode = (data: unknown): boolean =>
  (data as { code?: unknown } | null | undefined)?.code === APP_UPDATE_REQUIRED_CODE;

/** HTTP: 426 AND the code (a proxy's bare 426 must not block the app). */
export const isUpdateRequiredResponse = (status: unknown, data: unknown): boolean =>
  status === 426 && isUpdateRequiredCode(data);

type Listener = () => void;
const listeners = new Set<Listener>();
let updateRequired = false;

export const markUpdateRequired = (): void => {
  if (updateRequired) return;
  updateRequired = true;
  listeners.forEach((l) => l());
};

export const isUpdateRequired = (): boolean => updateRequired;

export const subscribeUpdateRequired = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
