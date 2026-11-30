// design: tokens-only
/**
 * BeSync Root Navigator
 * Switches between Auth and Main stacks based on auth state. Header colours come from the theme.
 */

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { View, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { ProfilePauseProvider } from '../contexts/ProfilePauseContext';
import { AuthStack } from './AuthStack';
import { MainTabs } from './MainTabs';
import { VaultScreen } from '../screens/main/VaultScreen';
import { EditProfileScreen } from '../screens/main/EditProfileScreen';
import { DetailsEditScreen } from '../screens/main/DetailsEditScreen';
import { SensitiveDetailsScreen } from '../screens/main/SensitiveDetailsScreen';
import { EditPromptsScreen } from '../screens/main/EditPromptsScreen';
import { ProfileCompletenessScreen } from '../screens/main/ProfileCompletenessScreen';
import { ChatThreadScreen } from '../screens/main/ChatThreadScreen';
import { SettingsScreen } from '../screens/main/SettingsScreen';
import { HelpSafetyScreen } from '../screens/main/HelpSafetyScreen';
import { BlockedUsersScreen } from '../screens/main/BlockedUsersScreen';
import { PublicProfileScreen } from '../screens/main/PublicProfileScreen';
import { SyncSignalsScreen } from '../screens/main/SyncSignalsScreen';
import { PremiumScreen } from '../screens/main/PremiumScreen';
import { LikesReceivedScreen } from '../screens/main/LikesReceivedScreen';
import { OnboardingFlow } from '../screens/onboarding/OnboardingFlow';
import { TermsOfServiceScreen } from '../screens/legal/TermsOfServiceScreen';
import { PrivacyPolicyScreen } from '../screens/legal/PrivacyPolicyScreen';
import { VerificationScreen } from '../screens/verification/VerificationScreen';
import { RootStackParamList } from './types';
import { navigationRef } from './navigationRef';
import { PushTapHandler } from './PushTapHandler';
import { useTheme, type ColorRoles } from '../design';
import { t, type TranslationKey } from '../i18n';
import { isUpdateRequired, subscribeUpdateRequired } from '../api/appVersion';
import { UpdateRequiredScreen } from '../screens/UpdateRequiredScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

/** A visible header on the theme surface: used by every screen that shows a title bar. */
const stackHeader = (
  colors: ColorRoles,
  title: TranslationKey,
  extra: NativeStackNavigationOptions = {},
): NativeStackNavigationOptions => ({
  headerShown: true,
  headerTitle: t(title),
  headerStyle: { backgroundColor: colors.bg },
  headerTintColor: colors.text,
  ...extra,
});

export const RootNavigator: React.FC = () => {
  const { isAuthenticated, isRestoring } = useAuth();
  const { colors, reduceMotion } = useTheme();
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
      <View style={[styles.loadingContainer, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ProfilePauseProvider enabled={isAuthenticated}>
      <NavigationContainer ref={navigationRef} onReady={() => setIsNavigationReady(true)}>
        {Platform.OS !== 'web' && (
          <PushTapHandler isAuthenticated={isAuthenticated} isNavigationReady={isNavigationReady} />
        )}
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {isAuthenticated ? (
            <>
              <Stack.Screen name="Main" component={MainTabs} />
              {/* Profile setup after sign-in: no swipe-back, it resets to Main when done. */}
              <Stack.Screen
                name="Onboarding"
                component={OnboardingFlow}
                options={{ gestureEnabled: false, animation: reduceMotion ? 'none' : 'fade' }}
              />
              <Stack.Screen
                name="LikesReceived"
                component={LikesReceivedScreen}
                options={stackHeader(colors, 'likes.title')}
              />
              <Stack.Screen
                name="Vault"
                component={VaultScreen}
                options={stackHeader(colors, 'nav.vault', { presentation: 'modal' })}
              />
              <Stack.Screen
                name="EditProfile"
                component={EditProfileScreen}
                options={{ headerShown: false, presentation: 'modal' }}
              />
              <Stack.Screen
                name="DetailsEdit"
                component={DetailsEditScreen}
                options={{ headerShown: false, presentation: 'modal' }}
              />
              <Stack.Screen name="SensitiveDetails" component={SensitiveDetailsScreen} options={{ headerShown: false }} />
              <Stack.Screen
                name="EditPrompts"
                component={EditPromptsScreen}
                options={stackHeader(colors, 'nav.editPrompts', { presentation: 'modal' })}
              />
              <Stack.Screen
                name="ProfileCompleteness"
                component={ProfileCompletenessScreen}
                options={stackHeader(colors, 'completeness.nav.title')}
              />
              <Stack.Screen name="Settings" component={SettingsScreen} options={stackHeader(colors, 'nav.settings')} />
              <Stack.Screen
                name="BlockedUsers"
                component={BlockedUsersScreen}
                options={stackHeader(colors, 'nav.blockedUsers')}
              />
              <Stack.Screen
                name="SyncSignals"
                component={SyncSignalsScreen}
                options={stackHeader(colors, 'nav.syncSignals')}
              />
              <Stack.Screen name="Premium" component={PremiumScreen} options={{ presentation: 'modal' }} />
              <Stack.Screen name="HelpSafety" component={HelpSafetyScreen} options={stackHeader(colors, 'nav.help')} />
              <Stack.Screen name="Terms" component={TermsOfServiceScreen} />
              <Stack.Screen name="Privacy" component={PrivacyPolicyScreen} />
              <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
              <Stack.Screen
                name="PublicProfile"
                component={PublicProfileScreen}
                options={stackHeader(colors, 'nav.publicProfile')}
              />
              <Stack.Screen
                name="Verification"
                component={VerificationScreen}
                options={stackHeader(colors, 'nav.verification')}
              />
            </>
          ) : (
            <Stack.Screen name="Auth" component={AuthStack} />
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </ProfilePauseProvider>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
