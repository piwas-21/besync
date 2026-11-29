/**
 * BeSync Mobile App Entry Point
 */

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StyleSheet } from 'react-native';
import { AuthProvider } from './src/contexts/AuthContext';
import { SubscriptionProvider } from './src/contexts/SubscriptionContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { initMonitoring, wrapRoot } from './src/services/monitoring';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, ToastProvider, fontAssets } from './src/design';

// No-op unless EXPO_PUBLIC_SENTRY_DSN is set.
initMonitoring();

function App() {
  // The app renders right away with the system font; brand fonts switch in once loaded
  // (a load error simply keeps the system font).
  const [fontsLoaded] = useFonts(fontAssets);
  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaProvider>
        {/* Light until the screens adopt the design tokens (T-069); app.json also forces light. */}
        <ThemeProvider scheme="light" fontsReady={fontsLoaded}>
          <ErrorBoundary>
            <AuthProvider>
              <SubscriptionProvider>
                <StatusBar style="light" />
                {/* The toast host sits beside the navigator and floats above every screen. */}
                <ToastProvider>
                  <RootNavigator />
                </ToastProvider>
              </SubscriptionProvider>
            </AuthProvider>
          </ErrorBoundary>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default wrapRoot(App);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
