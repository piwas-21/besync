// design: tokens-only
/**
 * BeSync Blocked Users Screen
 * Lists users the current user has blocked, with Unblock. The unblock confirm stays a native
 * Alert (it is a choice); a failed unblock is a toast.
 */

import React, { useState, useCallback } from 'react';
import { ActivityIndicator, Alert, FlatList, RefreshControl, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Button, EmptyState, Text, screenGutter, useTheme, useToast } from '../../design';
import { t } from '../../i18n';
import { markUserUnblocked } from '../../services/safetyEvents';
import { safetyApi, BlockedUser, getSafetyErrorMessage } from '../../api/safety';

const AVATAR_SIZE = 44;

export const BlockedUsersScreen: React.FC = () => {
  const { colors, radius, space } = useTheme();
  const toast = useToast();
  const [blocks, setBlocks] = useState<BlockedUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setBlocks(await safetyApi.listBlocks());
    } catch {
      setError(t('settings.blocked.loadFailed'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const unblock = (item: BlockedUser) => {
    const name = item.displayName?.trim() || t('settings.blocked.fallbackName');
    Alert.alert(t('settings.blocked.unblockTitle'), t('settings.blocked.unblockMessage', { name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.blocked.unblock'),
        onPress: async () => {
          setPendingId(item.blockedUserId);
          try {
            await safetyApi.unblockUser(item.blockedUserId);
            markUserUnblocked(item.blockedUserId);
            setBlocks((prev) => prev.filter((b) => b.blockedUserId !== item.blockedUserId));
          } catch (err) {
            toast.show({
              message: getSafetyErrorMessage(err, t('settings.blocked.unblockFailed')),
              tone: 'error',
            });
          } finally {
            setPendingId(null);
          }
        },
      },
    ]);
  };

  const centered = { flex: 1, backgroundColor: colors.bg, justifyContent: 'center' } as const;

  if (isLoading) {
    return (
      <View style={[centered, { alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('settings.blocked.loading')} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={centered}>
        <EmptyState
          title={t('settings.blocked.errorTitle')}
          body={error}
          primaryAction={{ label: t('settings.blocked.retry'), onPress: () => void load() }}
        />
      </View>
    );
  }

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.bg }}
      data={blocks}
      keyExtractor={(item) => item.blockedUserId}
      contentContainerStyle={blocks.length === 0 ? { flex: 1, justifyContent: 'center' } : undefined}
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
      ListEmptyComponent={
        <EmptyState title={t('settings.blocked.emptyTitle')} body={t('settings.blocked.emptyBody')} />
      }
      renderItem={({ item }) => {
        const name = item.displayName?.trim() || t('settings.blocked.fallbackName');
        const pending = pendingId === item.blockedUserId;
        return (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: screenGutter,
              paddingVertical: space.sm,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}
          >
            <View
              style={{
                width: AVATAR_SIZE,
                height: AVATAR_SIZE,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
                justifyContent: 'center',
                alignItems: 'center',
                marginRight: space.md,
              }}
            >
              <Text variant="headline">{name.charAt(0).toUpperCase()}</Text>
            </View>
            <Text variant="body" numberOfLines={1} style={{ flex: 1 }}>
              {name}
            </Text>
            <Button
              label={t('settings.blocked.unblock')}
              accessibilityLabel={t('settings.blocked.unblockLabel', { name })}
              variant="secondary"
              size="sm"
              disabled={pending}
              onPress={() => unblock(item)}
            />
          </View>
        );
      }}
    />
  );
};
