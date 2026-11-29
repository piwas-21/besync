// design: tokens-only
/**
 * BeSync Main Tab Navigator: Discover, Chats, Profile on a glass tab bar. The Chats tab carries
 * the your-turn count as a badge (hidden at 0); the count refreshes whenever this screen gains
 * focus and every time a tab is pressed.
 */

import React, { useCallback } from 'react';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { MainTabParamList } from './types';
import { ProfileScreen } from '../screens/main/ProfileScreen';
import { ChatScreen } from '../screens/main/ChatScreen';
import { DiscoverScreen } from '../screens/main/DiscoverScreen';
import { AnalyticsConsentPrompt } from '../components/AnalyticsConsentPrompt';
import { Icon, type IconName } from '../design';
import { useYourTurn } from '../hooks/useYourTurn';
import { t, tp } from '../i18n';
import { GlassTabBar } from './GlassTabBar';

const Tab = createBottomTabNavigator<MainTabParamList>();

const renderTabBar = (props: BottomTabBarProps) => <GlassTabBar {...props} />;

const tabIcon =
  (name: IconName) =>
  ({ focused }: { focused: boolean }) => <Icon name={name} size={24} color={focused ? 'primary' : 'textMuted'} />;

export const MainTabs: React.FC = () => {
  const { count, refresh } = useYourTurn();
  const refreshOnPress = useCallback(() => {
    void refresh();
  }, [refresh]);
  const listeners = { tabPress: refreshOnPress };

  return (
    <>
      <AnalyticsConsentPrompt />
      <Tab.Navigator initialRouteName="Discover" tabBar={renderTabBar} screenOptions={{ headerShown: false }}>
        <Tab.Screen
          name="Discover"
          component={DiscoverScreen}
          listeners={listeners}
          options={{
            title: t('tabs.discover.label'),
            tabBarAccessibilityLabel: t('tabs.discover.a11y'),
            tabBarIcon: tabIcon('compass'),
          }}
        />
        <Tab.Screen
          name="Chat"
          component={ChatScreen}
          listeners={listeners}
          options={{
            title: t('tabs.chat.label'),
            tabBarAccessibilityLabel: count > 0 ? tp('tabs.chat.waiting', count) : t('tabs.chat.a11y'),
            tabBarBadge: count > 0 ? count : undefined,
            tabBarIcon: tabIcon('message-circle'),
          }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileScreen}
          listeners={listeners}
          options={{
            title: t('tabs.profile.label'),
            tabBarAccessibilityLabel: t('tabs.profile.a11y'),
            tabBarIcon: tabIcon('user'),
          }}
        />
      </Tab.Navigator>
    </>
  );
};
