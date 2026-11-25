/**
 * BeSync Notifications Hook
 *
 * Push permission state and the in-context permission ask. Permission is never
 * requested at app start: call askInContext() when the user opens Chat (where
 * matches and messages live) and enable() from Settings.
 *
 * Registering the device after login and unregistering on logout is done in
 * AuthContext, not here.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking } from 'react-native';
import {
  PushPermission,
  getPushPermission,
  isPushSupported,
  markPermissionPromptSeen,
  registerPushToken,
  requestPushPermission,
  shouldAskPermissionInContext,
} from '../services/notifications';

interface UseNotificationsResult {
  /** False in Expo Go (Android), on simulators, on web, or without an EAS projectId. */
  isSupported: boolean;
  permission: PushPermission;
  /** Request permission (or open system settings when it was blocked), then register. */
  enable: () => Promise<boolean>;
  /** Show the one-time friendly ask, if it applies. Safe to call on every focus. */
  askInContext: () => Promise<void>;
  refresh: () => Promise<void>;
}

export function useNotifications(): UseNotificationsResult {
  const [permission, setPermission] = useState<PushPermission>('undetermined');
  const asking = useRef(false);
  const isSupported = isPushSupported();

  const refresh = useCallback(async () => {
    const status = await getPushPermission();
    setPermission(status);
    // Granted (e.g. just allowed in system settings): make sure the device is registered.
    if (status === 'granted') void registerPushToken();
  }, []);

  useEffect(() => {
    void refresh();
    // Coming back from the system settings screen changes the permission.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const enable = useCallback(async (): Promise<boolean> => {
    if (!isSupported) return false;
    const status = await getPushPermission();
    if (status === 'denied') {
      // The OS will not show the prompt again; only system settings can turn it on.
      await Linking.openSettings();
      return false;
    }
    const granted = await requestPushPermission();
    await refresh();
    return granted;
  }, [isSupported, refresh]);

  const askInContext = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      if (!(await shouldAskPermissionInContext())) return;
      await markPermissionPromptSeen();
      Alert.alert(
        'Stay in sync',
        'Get a heads-up when you match or someone writes to you. No marketing, ever, and message text is never shown in a notification.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Turn on', onPress: () => void enable() },
        ],
      );
    } finally {
      asking.current = false;
    }
  }, [enable]);

  return { isSupported, permission, enable, askInContext, refresh };
}

export default useNotifications;
