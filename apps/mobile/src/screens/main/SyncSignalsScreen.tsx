// design: tokens-only
/**
 * BeSync Sync Signals Screen
 * Lists Sync Signals the user received (sender name, photo and their message).
 * No unread badges or counters: it is simply a calm list.
 */

import React, { useState, useCallback } from 'react';
import { ActivityIndicator, FlatList, Image, RefreshControl, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { syncSignalApi, type ReceivedSyncSignal } from '../../api/syncSignal';
import { Button, Card, EmptyState, Text, useTheme } from '../../design';
import { t } from '../../i18n';

const AVATAR = 56;

export const SyncSignalsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, space, radius } = useTheme();
  const [signals, setSignals] = useState<ReceivedSyncSignal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setSignals(await syncSignalApi.getReceived());
    } catch {
      setError(t('syncSignals.loadFailed'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const centered = {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: 'center',
    alignItems: 'center',
    padding: space.lg,
  } as const;

  if (isLoading) {
    return (
      <View style={centered}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('syncSignals.loading')} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={centered}>
        <Text variant="headline" accessibilityRole="alert" style={{ textAlign: 'center' }}>
          {error}
        </Text>
        <View style={{ marginTop: space.md }}>
          <Button label={t('syncSignals.retry')} onPress={load} />
        </View>
      </View>
    );
  }

  const renderItem = ({ item }: { item: ReceivedSyncSignal }) => {
    const name = item.senderName || t('syncSignals.someone');
    return (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => navigation.navigate('PublicProfile', { userId: item.fromUserId })}
        accessibilityRole="button"
        accessibilityLabel={t('syncSignals.viewProfile', { name })}
        style={{ marginBottom: space.sm }}
      >
        <Card style={{ flexDirection: 'row' }}>
          {item.senderPhoto ? (
            <Image
              source={{ uri: item.senderPhoto }}
              style={{ width: AVATAR, height: AVATAR, borderRadius: radius.full }}
              accessible={false}
              importantForAccessibility="no"
            />
          ) : (
            <View
              style={{
                width: AVATAR,
                height: AVATAR,
                borderRadius: radius.full,
                backgroundColor: colors.primarySoft,
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <Text variant="title2" color="onPrimarySoft">
                {name.charAt(0).toUpperCase()}
              </Text>
            </View>
          )}
          <View style={{ flex: 1, marginLeft: space.md }}>
            <Text variant="headline">{name}</Text>
            <Text variant="body" style={{ marginTop: space.xxs }}>
              {item.message}
            </Text>
            <Text variant="caption" color="textMuted" style={{ marginTop: space.xxs }}>
              {new Date(item.createdAt).toLocaleDateString()}
            </Text>
          </View>
        </Card>
      </TouchableOpacity>
    );
  };

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.bg }}
      data={signals}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      contentContainerStyle={signals.length === 0 ? { flexGrow: 1, justifyContent: 'center' } : { padding: space.md }}
      ListEmptyComponent={
        <EmptyState title={t('syncSignals.emptyTitle')} body={t('syncSignals.emptyBody')} />
      }
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => {
            setIsRefreshing(true);
            void load();
          }}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    />
  );
};
