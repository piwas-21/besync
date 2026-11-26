/**
 * BeSync Root Navigator
 * Switches between Auth and Main stacks based on auth state
 */

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { View, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { AuthStack } from './AuthStack';
import { MainTabs } from './MainTabs';
import { VaultScreen } from '../screens/main/VaultScreen';
import { EditProfileScreen } from '../screens/main/EditProfileScreen';
import { EditPromptsScreen } from '../screens/main/EditPromptsScreen';
import { ChatThreadScreen } from '../screens/main/ChatThreadScreen';
import { SettingsScreen } from '../screens/main/SettingsScreen';
import { BlockedUsersScreen } from '../screens/main/BlockedUsersScreen';
import { PublicProfileScreen } from '../screens/main/PublicProfileScreen';
import { SyncSignalsScreen } from '../screens/main/SyncSignalsScreen';
import { PremiumScreen } from '../screens/main/PremiumScreen';
import { TermsOfServiceScreen } from '../screens/legal/TermsOfServiceScreen';
import { PrivacyPolicyScreen } from '../screens/legal/PrivacyPolicyScreen';
import { VerificationScreen } from '../screens/verification/VerificationScreen';
import { RootStackParamList } from './types';
import { navigationRef } from './navigationRef';
import { PushTapHandler } from './PushTapHandler';
import { COLORS } from '../constants';
import { isUpdateRequired, subscribeUpdateRequired } from '../api/appVersion';
import { UpdateRequiredScreen } from '../screens/UpdateRequiredScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const RootNavigator: React.FC = () => {
  const { isAuthenticated, isRestoring } = useAuth();
  const [isNavigationReady, setIsNavigationReady] = useState(false);
  const updateRequired = useSyncExternalStore(subscribeUpdateRequired, isUpdateRequired);

  // The container unmounts while the stored session is restored; it is ready again via onReady.
  // Login, register and social login do NOT swap the navigator: a screen that unmounted mid-request
  // would lose its error state, so those screens keep their own busy state.
  useEffect(() => {
    if (isRestoring) setIsNavigationReady(false);
  }, [isRestoring]);

  // Forced update (T-054): blocks everything, nothing underneath is reachable.
  if (updateRequired) return <UpdateRequiredScreen />;

  // Show loading screen only while the stored session is being restored at app start
  if (isRestoring) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} onReady={() => setIsNavigationReady(true)}>
      {Platform.OS !== 'web' && (
        <PushTapHandler isAuthenticated={isAuthenticated} isNavigationReady={isNavigationReady} />
      )}
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {isAuthenticated ? (
          <>
            <Stack.Screen name="Main" component={MainTabs} />
            <Stack.Screen 
              name="Vault" 
              component={VaultScreen}
              options={{
                headerShown: true,
                headerTitle: 'The Vault',
                headerStyle: { backgroundColor: COLORS.background },
                headerTintColor: COLORS.textPrimary,
                presentation: 'modal',
              }}
            />
            <Stack.Screen 
              name="EditProfile" 
              component={EditProfileScreen}
              options={{
                headerShown: false,
                presentation: 'modal',
              }}
            />
            <Stack.Screen 
              name="EditPrompts" 
              component={EditPromptsScreen}
              options={{
                headerShown: true,
                headerTitle: 'My Prompts',
                headerStyle: { backgroundColor: COLORS.background },
                headerTintColor: COLORS.textPrimary,
                presentation: 'modal',
              }}
            />
            <Stack.Screen
              name="Settings"
              component={SettingsScreen}
              options={{
                headerShown: true,
                headerTitle: 'Settings',
                headerStyle: { backgroundColor: COLORS.background },
                headerTintColor: COLORS.textPrimary,
              }}
            />
            <Stack.Screen
              name="BlockedUsers"
              component={BlockedUsersScreen}
              options={{
                headerShown: true,
                headerTitle: 'Blocked users',
                headerStyle: { backgroundColor: COLORS.background },
                headerTintColor: COLORS.textPrimary,
              }}
            />
            <Stack.Screen
              name="SyncSignals"
              component={SyncSignalsScreen}
              options={{
                headerShown: true,
                headerTitle: 'Sync Signals',
                headerStyle: { backgroundColor: COLORS.background },
                headerTintColor: COLORS.textPrimary,
              }}
            />
            <Stack.Screen name="Premium" component={PremiumScreen} options={{ presentation: 'modal' }} />
            <Stack.Screen name="Terms" component={TermsOfServiceScreen} />
            <Stack.Screen name="Privacy" component={PrivacyPolicyScreen} />
            <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
            <Stack.Screen
              name="PublicProfile"
              component={PublicProfileScreen}
              options={{
                headerShown: true,
                headerTitle: 'Profile',
                headerStyle: { backgroundColor: COLORS.background },
                headerTintColor: COLORS.textPrimary,
              }}
            />
            <Stack.Screen
              name="Verification"
              component={VerificationScreen}
              options={{
                headerShown: true,
                headerTitle: 'Verification',
                headerStyle: { backgroundColor: COLORS.background },
                headerTintColor: COLORS.textPrimary,
              }}
            />
          </>
        ) : (
          <Stack.Screen name="Auth" component={AuthStack} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
