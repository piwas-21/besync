/**
 * BeSync Blocked Users Screen
 * Lists users the current user has blocked, with Unblock.
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { markUserUnblocked } from '../../services/safetyEvents';
import { safetyApi, BlockedUser, getSafetyErrorMessage } from '../../api/safety';

const FALLBACK_NAME = 'Blocked user';

export const BlockedUsersScreen: React.FC = () => {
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
      setError('Failed to load blocked users');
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
    const name = item.displayName?.trim() || FALLBACK_NAME;
    Alert.alert('Unblock', `Unblock ${name}? They may be able to see your profile again.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Unblock',
        onPress: async () => {
          setPendingId(item.blockedUserId);
          try {
            await safetyApi.unblockUser(item.blockedUserId);
            markUserUnblocked(item.blockedUserId);
            setBlocks((prev) => prev.filter((b) => b.blockedUserId !== item.blockedUserId));
          } catch (err) {
            Alert.alert('Error', getSafetyErrorMessage(err, 'Failed to unblock. Please try again.'));
          } finally {
            setPendingId(null);
          }
        },
      },
    ]);
  };

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>Something went wrong</Text>
        <Text style={styles.emptySubtitle}>{error}</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.retryButton} onPress={load}>
          <Text style={styles.retryText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.container}
      data={blocks}
      keyExtractor={(item) => item.blockedUserId}
      contentContainerStyle={blocks.length === 0 ? styles.emptyContainer : undefined}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => {
            setIsRefreshing(true);
            load();
          }}
          tintColor={COLORS.primary}
          colors={[COLORS.primary]}
        />
      }
      ListEmptyComponent={
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>No blocked users</Text>
          <Text style={styles.emptySubtitle}>People you block will appear here.</Text>
        </View>
      }
      renderItem={({ item }) => {
        const name = item.displayName?.trim() || FALLBACK_NAME;
        return (
          <View style={styles.row}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ disabled: pendingId === item.blockedUserId }}
              style={[styles.unblockButton, pendingId === item.blockedUserId && styles.disabled]}
              onPress={() => unblock(item)}
              disabled={pendingId === item.blockedUserId}
              accessibilityLabel={`Unblock ${name}`}
            >
              <Text style={styles.unblockText}>Unblock</Text>
            </TouchableOpacity>
          </View>
        );
      }}
    />
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  emptyContainer: { flex: 1 },
  emptyTitle: {
    fontSize: FONT_SIZES.xl,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  emptySubtitle: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: SPACING.lg,
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: 8,
  },
  retryText: { color: COLORS.textPrimary, fontWeight: '600', fontSize: FONT_SIZES.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
  },
  avatarText: { color: COLORS.textPrimary, fontSize: FONT_SIZES.lg, fontWeight: '600' },
  name: { flex: 1, color: COLORS.textPrimary, fontSize: FONT_SIZES.md, fontWeight: '500' },
  unblockButton: {
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  unblockText: { color: COLORS.primary, fontSize: FONT_SIZES.sm, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});

export default BlockedUsersScreen;
