/**
 * Push Notifications Service
 *
 * R2.7: Expo Push Notifications integration.
 * Handles token registration, permission requests, and local notifications.
 *
 * Quality Gate: 5/5 competitors use push. Critical for match and chat alerts.
 */

import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import apiClient from '../api/client';

// Configure notification handling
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
  platform: string;
}

export interface LocalNotificationData {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export const notificationService = {
  /**
   * Request notification permissions
   */
  requestPermissions: async (): Promise<boolean> => {
    if (!Constants.isDevice) {
      console.log('Push notifications require a physical device');
      return false;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    return finalStatus === 'granted';
  },

  /**
   * Get Expo push token
   */
  getPushToken: async (): Promise<PushToken | null> => {
    try {
      const tokenData = await Notifications.getExpoPushTokenAsync({
        projectId: Constants.expoConfig?.extra?.eas?.projectId,
      });

      const pushToken: PushToken = {
        token: tokenData.data,
        platform: Platform.OS,
      };

      // Register token with backend
      try {
        await apiClient.post('/notifications/register', pushToken);
      } catch {
        console.log('Failed to register push token with backend');
      }

      return pushToken;
    } catch (error) {
      console.error('Failed to get push token:', error);
      return null;
    }
  },

  /**
   * Register for push notifications (full flow: permissions + token + channels)
   */
  registerForPushNotifications: async (): Promise<string | null> => {
    const granted = await notificationService.requestPermissions();
    if (!granted) return null;

    const pushToken = await notificationService.getPushToken();
    if (!pushToken) return null;

    // Android-specific channel configuration
    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('default', {
        name: 'Default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#6366F1',
      });

      Notifications.setNotificationChannelAsync('matches', {
        name: 'Matches',
        description: 'New match notifications',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 500, 250, 500],
        lightColor: '#6366F1',
      });

      Notifications.setNotificationChannelAsync('messages', {
        name: 'Messages',
        description: 'New message notifications',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    return pushToken.token;
  },

  /**
   * Schedule a local notification
   */
  scheduleLocalNotification: async (
    notification: LocalNotificationData,
  ): Promise<string> => {
    return Notifications.scheduleNotificationAsync({
      content: {
        title: notification.title,
        body: notification.body,
        data: notification.data,
        priority: Notifications.AndroidNotificationPriority.HIGH,
      },
      trigger: { seconds: 1, type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL },
    });
  },

  /**
   * Add notification received listener (foreground)
   */
  addNotificationReceivedListener: (
    callback: (notification: Notifications.Notification) => void,
  ): Notifications.Subscription => {
    return Notifications.addNotificationReceivedListener(callback);
  },

  /**
   * Add notification response listener (tap on notification)
   */
  addNotificationResponseListener: (
    callback: (response: Notifications.NotificationResponse) => void,
  ): Notifications.Subscription => {
    return Notifications.addNotificationResponseReceivedListener(callback);
  },
};

export default notificationService;
