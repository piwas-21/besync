// design: tokens-only
/**
 * Blocking, non-dismissible screen shown when the server refuses this app version (T-054).
 */

import React from 'react';
import { Linking, Platform, View } from 'react-native';
import { Button, Text, useTheme } from '../design';
import { t } from '../i18n';

const ANDROID_PACKAGE = 'app.besync.mobile';
const PLAY_HTTPS = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;
const APP_STORE_SEARCH = 'https://apps.apple.com/search?term=BeSync';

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

export const UpdateRequiredScreen: React.FC = () => {
  const { colors, space } = useTheme();
  return (
    <View
      testID="update-required-screen"
      style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center', padding: space.xxl, gap: space.md }}
    >
      <Text variant="title1" accessibilityRole="header" style={{ textAlign: 'center' }}>
        {t('appUpdate.title')}
      </Text>
      <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginBottom: space.md }}>
        {t('appUpdate.message')}
      </Text>
      {Platform.OS === 'web' ? (
        <Button
          label={t('appUpdate.reload')}
          accessibilityLabel={t('appUpdate.reloadA11y')}
          onPress={() => window.location.reload()}
        />
      ) : (
        <Button
          label={t('appUpdate.update')}
          accessibilityLabel={t('appUpdate.updateA11y')}
          onPress={() => void openStore()}
        />
      )}
    </View>
  );
};
