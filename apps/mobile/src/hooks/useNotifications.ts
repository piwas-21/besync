/**
 * BeSync Notification Hook
 * 
 * React hook for integrating notifications into the app.
 * Handles permission requests, token registration, and notification listeners.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import * as Notifications from 'expo-notifications';
import { notificationService, PushToken } from '../services/notifications';

interface UseNotificationsResult {
  isPermissionGranted: boolean;
  pushToken: PushToken | null;
  isLoading: boolean;
  requestPermissions: () => Promise<boolean>;
  scheduleNotification: (title: string, body: string, data?: Record<string, unknown>) => Promise<string>;
}

export function useNotifications(): UseNotificationsResult {
  const [isPermissionGranted, setIsPermissionGranted] = useState(false);
  const [pushToken, setPushToken] = useState<PushToken | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  
  const notificationListener = useRef<Notifications.Subscription | null>(null);
  const responseListener = useRef<Notifications.Subscription | null>(null);

  // Initialize on mount
  useEffect(() => {
    const initialize = async () => {
      try {
        // Check existing permissions
        const { status } = await Notifications.getPermissionsAsync();
        setIsPermissionGranted(status === 'granted');

        // If already granted, get push token
        if (status === 'granted') {
          const token = await notificationService.getPushToken();
          setPushToken(token);
        }
      } catch (error) {
        console.error('Notification initialization error:', error);
      } finally {
        setIsLoading(false);
      }
    };

    initialize();

    // Set up notification listeners
    notificationListener.current = notificationService.addNotificationReceivedListener(
      (notification) => {
        console.log('Notification received:', notification);
        // Handle foreground notification
      }
    );

    responseListener.current = notificationService.addNotificationResponseListener(
      (response) => {
        console.log('Notification response:', response);
        // Handle notification tap - navigate to relevant screen
        const data = response.notification.request.content.data;
        if (data?.conversationId) {
          // Navigate to chat conversation
        } else if (data?.matchId) {
          // Navigate to match details
        }
      }
    );

    // Cleanup listeners on unmount
    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  const requestPermissions = useCallback(async (): Promise<boolean> => {
    setIsLoading(true);
    try {
      const granted = await notificationService.requestPermissions();
      setIsPermissionGranted(granted);

      if (granted) {
        const token = await notificationService.getPushToken();
        setPushToken(token);
      }

      return granted;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const scheduleNotification = useCallback(
    async (title: string, body: string, data?: Record<string, unknown>): Promise<string> => {
      return notificationService.scheduleLocalNotification({ title, body, data });
    },
    []
  );

  return {
    isPermissionGranted,
    pushToken,
    isLoading,
    requestPermissions,
    scheduleNotification,
  };
}

export default useNotifications;
