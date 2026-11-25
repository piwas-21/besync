/**
 * BeSync Mobile App Entry Point
 */

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StyleSheet } from 'react-native';
import { AuthProvider } from './src/contexts/AuthContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { initMonitoring, wrapRoot } from './src/services/monitoring';

// No-op unless EXPO_PUBLIC_SENTRY_DSN is set.
initMonitoring();

function App() {
  return (
    <GestureHandlerRootView style={styles.container}>
      <ErrorBoundary>
        <AuthProvider>
          <StatusBar style="light" />
          <RootNavigator />
        </AuthProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

export default wrapRoot(App);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
