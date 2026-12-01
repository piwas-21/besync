// design: tokens-only
/**
 * BeSync Main Tab Navigator: Discover, Likes, Chats, Profile on a glass tab bar. Likes carries the
 * count of live likes and Chats the your-turn count as badges (hidden at 0); both refresh whenever
 * this screen gains focus and every time a tab is pressed.
 */

import React, { useMemo } from 'react';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { MainTabParamList } from './types';
import { ProfileScreen } from '../screens/main/ProfileScreen';
import { ChatScreen } from '../screens/main/ChatScreen';
import { DiscoverScreen } from '../screens/main/DiscoverScreen';
import { LikesScreen } from '../screens/main/LikesScreen';
import { AnalyticsConsentPrompt } from '../components/AnalyticsConsentPrompt';
import { NotificationAskHost } from '../features/notifications/NotificationAskHost';
import { Icon, type IconName } from '../design';
import { useYourTurn } from '../hooks/useYourTurn';
import { useLikesCount } from '../features/likes/useLikesCount';
import { t, tp } from '../i18n';
import { GlassTabBar } from './GlassTabBar';

const Tab = createBottomTabNavigator<MainTabParamList>();

const renderTabBar = (props: BottomTabBarProps) => <GlassTabBar {...props} />;

const tabIcon =
  (name: IconName) =>
  ({ focused }: { focused: boolean }) => <Icon name={name} size={24} weight={focused ? 'fill' : 'regular'} color={focused ? 'primary' : 'textMuted'} />;

export const MainTabs: React.FC = () => {
  const { count, refresh } = useYourTurn();
  const { count: likesCount, refresh: refreshLikes } = useLikesCount();
  const listeners = useMemo(
    () => ({
      tabPress: () => {
        void refresh();
        void refreshLikes();
      },
    }),
    [refresh, refreshLikes],
  );

  return (
    <>
      <AnalyticsConsentPrompt />
      <NotificationAskHost />
      <Tab.Navigator initialRouteName="Discover" tabBar={renderTabBar} screenOptions={{ headerShown: false }}>
        <Tab.Screen
          name="Discover"
          component={DiscoverScreen}
          listeners={listeners}
          options={{
            title: t('tabs.discover.label'),
            tabBarAccessibilityLabel: t('tabs.discover.a11y'),
            tabBarIcon: tabIcon('discover'),
          }}
        />
        <Tab.Screen
          name="Likes"
          component={LikesScreen}
          listeners={listeners}
          options={{
            title: t('tabs.likes.label'),
            tabBarAccessibilityLabel: likesCount > 0 ? tp('tabs.likes.waiting', likesCount) : t('tabs.likes.a11y'),
            tabBarBadge: likesCount > 0 ? likesCount : undefined,
            tabBarIcon: tabIcon('heart'),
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
            tabBarIcon: tabIcon('chat'),
          }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileScreen}
          listeners={listeners}
          options={{
            title: t('tabs.profile.label'),
            tabBarAccessibilityLabel: t('tabs.profile.a11y'),
            tabBarIcon: tabIcon('profile'),
          }}
        />
      </Tab.Navigator>
    </>
  );
};
