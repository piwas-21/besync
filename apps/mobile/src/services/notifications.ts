/**
 * BeSync Notification Service
 * 
 * Handles push notification registration, permissions, and handling.
 * Uses Expo Notifications API for cross-platform support.
 * 
 * Note: Push notifications require additional setup:
 * - iOS: APNs credentials via EAS
 * - Android: FCM project configuration
 * 
 * Local notifications work without credentials.
 */

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// Types
export interface PushToken {
  token: string;
  platform: 'ios' | 'android' | 'web';
}

export interface LocalNotificationData {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  trigger?: Notifications.NotificationTriggerInput;
}

// Notification Service
export const notificationService = {
  /**
   * Request notification permissions from the user
   * @returns Permission status
   */
  requestPermissions: async (): Promise<boolean> => {
    if (!Device.isDevice) {
      console.warn('Push notifications require a physical device');
      return false;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.warn('Notification permissions not granted');
      return false;
    }

    // Android requires channel configuration
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'BeSync',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#6366F1',
      });
    }

    return true;
  },

  /**
   * Get the Expo push token for this device
   * Requires FCM/APNs credentials to be configured
   */
  getPushToken: async (): Promise<PushToken | null> => {
    if (!Device.isDevice) {
      console.warn('Push token requires a physical device');
      return null;
    }

    try {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId;
      
      if (!projectId) {
        console.warn('EAS project ID not configured - push notifications disabled');
        return null;
      }

      const tokenData = await Notifications.getExpoPushTokenAsync({
        projectId,
      });

      return {
        token: tokenData.data,
        platform: Platform.OS as 'ios' | 'android',
      };
    } catch (error) {
      console.error('Failed to get push token:', error);
      return null;
    }
  },

  /**
   * Schedule a local notification
   * Works without push credentials
   */
  scheduleLocalNotification: async (
    notification: LocalNotificationData
  ): Promise<string> => {
    const identifier = await Notifications.scheduleNotificationAsync({
      content: {
        title: notification.title,
        body: notification.body,
        data: notification.data,
        sound: true,
      },
      trigger: notification.trigger || null, // null = immediately
    });

    return identifier;
  },

  /**
   * Cancel a scheduled notification
   */
  cancelNotification: async (identifier: string): Promise<void> => {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  },

  /**
   * Cancel all scheduled notifications
   */
  cancelAllNotifications: async (): Promise<void> => {
    await Notifications.cancelAllScheduledNotificationsAsync();
  },

  /**
   * Get the badge count (iOS only)
   */
  getBadgeCount: async (): Promise<number> => {
    return Notifications.getBadgeCountAsync();
  },

  /**
   * Set the badge count (iOS only)
   */
  setBadgeCount: async (count: number): Promise<void> => {
    await Notifications.setBadgeCountAsync(count);
  },

  /**
   * Add a listener for received notifications (foreground)
   */
  addNotificationReceivedListener: (
    callback: (notification: Notifications.Notification) => void
  ): Notifications.Subscription => {
    return Notifications.addNotificationReceivedListener(callback);
  },

  /**
   * Add a listener for notification responses (user tap)
   */
  addNotificationResponseListener: (
    callback: (response: Notifications.NotificationResponse) => void
  ): Notifications.Subscription => {
    return Notifications.addNotificationResponseReceivedListener(callback);
  },
};

export default notificationService;
