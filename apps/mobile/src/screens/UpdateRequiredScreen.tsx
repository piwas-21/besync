/**
 * Blocking, non-dismissible screen shown when the server refuses this app version (T-054).
 */

import React from 'react';
import { Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../constants';

const ANDROID_PACKAGE = 'app.besync.mobile';
const PLAY_HTTPS = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;
const APP_STORE_SEARCH = 'https://apps.apple.com/search?term=BeSync';

const UPDATE_MESSAGE = 'Please update BeSync to continue.';

const iosStoreUrl = (): string => {
  const id = process.env.EXPO_PUBLIC_IOS_APP_STORE_ID;
  return id ? `https://apps.apple.com/app/id${id}` : APP_STORE_SEARCH;
};

const openStore = async (): Promise<void> => {
  try {
    if (Platform.OS === 'android') {
      try {
        await Linking.openURL(`market://details?id=${ANDROID_PACKAGE}`);
      } catch {
        await Linking.openURL(PLAY_HTTPS);
      }
    } else if (Platform.OS === 'ios') {
      await Linking.openURL(iosStoreUrl());
    }
  } catch {
    // No store available: the screen stays, the user can update manually.
  }
};

export const UpdateRequiredScreen: React.FC = () => (
  <View style={styles.container} testID="update-required-screen">
    <Text style={styles.title} accessibilityRole="header">
      Update required
    </Text>
    <Text style={styles.message}>{UPDATE_MESSAGE}</Text>
    {Platform.OS === 'web' ? (
      <TouchableOpacity
        style={styles.button}
        onPress={() => window.location.reload()}
        accessibilityRole="button"
        accessibilityLabel="Reload BeSync"
      >
        <Text style={styles.buttonText}>Reload</Text>
      </TouchableOpacity>
    ) : (
      <TouchableOpacity
        style={styles.button}
        onPress={() => void openStore()}
        accessibilityRole="button"
        accessibilityLabel="Update BeSync"
      >
        <Text style={styles.buttonText}>Update</Text>
      </TouchableOpacity>
    )}
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  title: { color: COLORS.textPrimary, fontSize: 24, fontWeight: '700', marginBottom: 12 },
  message: { color: COLORS.textSecondary, fontSize: 16, textAlign: 'center', marginBottom: 24 },
  button: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  buttonText: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '600' },
});
