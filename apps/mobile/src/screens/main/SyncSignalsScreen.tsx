/**
 * BeSync Sync Signals Screen
 * Lists Sync Signals the user received (sender name, photo and their message).
 * No unread badges or counters: it is simply a calm list.
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { syncSignalApi, ReceivedSyncSignal } from '../../api/syncSignal';

const FALLBACK_NAME = 'Someone';

export const SyncSignalsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [signals, setSignals] = useState<ReceivedSyncSignal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setSignals(await syncSignalApi.getReceived());
    } catch {
      setError('Failed to load Sync Signals');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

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
        <Text style={styles.message}>{error}</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.retryButton} onPress={load}>
          <Text style={styles.retryText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const renderItem = ({ item }: { item: ReceivedSyncSignal }) => {
    const name = item.senderName || FALLBACK_NAME;
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.7}
        onPress={() => navigation.navigate('PublicProfile', { userId: item.fromUserId })}
        accessibilityRole="button"
        accessibilityLabel={`View ${name}'s profile`}
      >
        {item.senderPhoto ? (
          <Image source={{ uri: item.senderPhoto }} style={styles.avatar} accessible={false} importantForAccessibility="no" />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.content}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.signalMessage}>{item.message}</Text>
          <Text style={styles.date}>{new Date(item.createdAt).toLocaleDateString()}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <FlatList
      style={styles.list}
      data={signals}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      contentContainerStyle={signals.length === 0 ? styles.emptyContainer : styles.listContent}
      ListEmptyComponent={
        <View style={styles.center}>
          <Text style={styles.message}>No Sync Signals yet</Text>
          <Text style={styles.hint}>When someone sends you one, it will show up here.</Text>
        </View>
      }
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => {
            setIsRefreshing(true);
            void load();
          }}
          tintColor={COLORS.primary}
          colors={[COLORS.primary]}
        />
      }
    />
  );
};

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: COLORS.background },
  listContent: { padding: SPACING.md },
  emptyContainer: { flexGrow: 1 },
  center: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  message: { fontSize: FONT_SIZES.lg, color: COLORS.textPrimary, textAlign: 'center' },
  hint: { fontSize: FONT_SIZES.sm, color: COLORS.textSecondary, marginTop: SPACING.sm, textAlign: 'center' },
  retryButton: {
    marginTop: SPACING.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
  },
  retryText: { color: COLORS.textPrimary, fontWeight: '600' },
  card: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  avatarFallback: { backgroundColor: COLORS.surfaceLight, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: COLORS.textPrimary, fontSize: FONT_SIZES.xl, fontWeight: '700' },
  content: { flex: 1, marginLeft: SPACING.md },
  name: { fontSize: FONT_SIZES.md, fontWeight: '600', color: COLORS.textPrimary },
  signalMessage: { fontSize: FONT_SIZES.md, color: COLORS.textPrimary, marginTop: SPACING.xs },
  date: { fontSize: FONT_SIZES.xs, color: COLORS.textMuted, marginTop: SPACING.xs },
});

export default SyncSignalsScreen;
