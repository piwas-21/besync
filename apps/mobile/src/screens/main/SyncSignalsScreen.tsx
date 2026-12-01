// design: tokens-only
/**
 * BeSync Sync Signals Screen
 * Lists the Sync Signals the user received: who sent it, the photo or answer they reacted to,
 * their message and one clear action, "Match with {name}" (T-225). Matching opens the same calm
 * Match moment as Discover, with the signal as its story. No unread badges or counters.
 */

import React, { useState, useCallback, useRef } from 'react';
import { ActivityIndicator, FlatList, Image, RefreshControl, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { syncSignalApi, type ReceivedSyncSignal } from '../../api/syncSignal';
import type { OpeningContext } from '../../api/discover';
import { getApiErrorCode, isYourTurnLimit, PROFILE_PAUSED } from '../../api/apiError';
import { Button, Card, EmptyState, Text, haptics, useTheme, useToast } from '../../design';
import { useAuth } from '../../contexts/AuthContext';
import { OpeningItemView } from '../../features/chat/OpeningContextCard';
import { MatchMoment } from '../../features/discover/MatchMoment';
import { YourTurnLimitSheet } from '../../features/discover/YourTurnLimitSheet';
import type { MatchInfo } from '../../features/discover/useDiscoverDeck';
import { useViewer } from '../../features/discover/useViewerContext';
import { formatDate, t } from '../../i18n';

const AVATAR = 56;

/** A match made from a signal, with the chat it opened. */
interface SignalMatch {
  info: MatchInfo;
  conversationId: string;
}

/** The signal is the story of the match, unless the server sent its own opening context. */
const signalContext = (signal: ReceivedSyncSignal): OpeningContext => ({
  fromUserId: signal.fromUserId,
  note: signal.message,
  target: signal.targetType ? { type: signal.targetType, id: signal.targetId } : null,
  item: signal.item,
  source: 'signal',
});

export const SyncSignalsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, space, radius } = useTheme();
  const toast = useToast();
  const { user } = useAuth();
  const { photoUrl: myPhotoUrl } = useViewer();
  const [signals, setSignals] = useState<ReceivedSyncSignal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [match, setMatch] = useState<SignalMatch | null>(null);
  const [limit, setLimit] = useState<{ count: number; cap: number } | null>(null);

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

  const removeSignal = useCallback(
    (signalId: string) => setSignals((current) => current.filter((s) => s.id !== signalId)),
    [],
  );

  const accept = useCallback(
    async (signal: ReceivedSyncSignal) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusyId(signal.id);
      try {
        const res = await syncSignalApi.accept(signal.id);
        haptics.success();
        removeSignal(signal.id);
        setMatch({
          conversationId: res.conversationId,
          info: {
            userId: signal.fromUserId,
            name: signal.senderName || t('syncSignals.someone'),
            photoUrl: signal.senderPhoto ?? null,
            matchId: res.matchId,
            openingContext: res.openingContext ?? signalContext(signal),
          },
        });
      } catch (err) {
        const turn = isYourTurnLimit(err);
        if (turn) {
          setLimit(turn);
        } else if (getApiErrorCode(err) === PROFILE_PAUSED) {
          toast.show({ message: t('syncSignals.paused') });
        } else if ((err as { response?: { status?: number } } | null)?.response?.status === 404) {
          removeSignal(signal.id);
          toast.show({ message: t('syncSignals.gone') });
        } else {
          toast.show({ message: t('syncSignals.failed'), tone: 'error' });
        }
      } finally {
        busyRef.current = false;
        setBusyId(null);
      }
    },
    [removeSignal, toast],
  );

  const sayHi = useCallback(() => {
    if (!match) return;
    setMatch(null);
    navigation.navigate('ChatThread', {
      conversationId: match.conversationId,
      otherUserId: match.info.userId,
      otherUserName: match.info.name,
      otherUserPhotoUrl: match.info.photoUrl,
    });
  }, [match, navigation]);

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
      <Card style={{ marginBottom: space.sm }}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => navigation.navigate('PublicProfile', { userId: item.fromUserId })}
          accessibilityRole="button"
          accessibilityLabel={t('syncSignals.viewProfile', { name })}
          style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}
        >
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
            <Text variant="caption" color="textMuted" style={{ marginTop: space.xxs }}>
              {formatDate(item.createdAt)}
            </Text>
          </View>
        </TouchableOpacity>
        {item.item ? <OpeningItemView item={item.item} /> : null}
        <Text variant="prompt" style={{ marginTop: space.sm }}>
          {item.message}
        </Text>
        <View style={{ marginTop: space.md }}>
          <Button
            label={t('syncSignals.match', { name })}
            onPress={() => void accept(item)}
            loading={busyId === item.id}
            disabled={busyId !== null && busyId !== item.id}
          />
        </View>
      </Card>
    );
  };

  return (
    <>
      <FlatList
        style={{ flex: 1, backgroundColor: colors.bg }}
        data={signals}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={signals.length === 0 ? { flexGrow: 1, justifyContent: 'center' } : { padding: space.md }}
        ListEmptyComponent={<EmptyState title={t('syncSignals.emptyTitle')} body={t('syncSignals.emptyBody')} />}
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
      <MatchMoment
        match={match?.info ?? null}
        meId={user?.id ? String(user.id) : undefined}
        myPhotoUrl={myPhotoUrl}
        onSayHi={sayHi}
        onKeepLooking={() => setMatch(null)}
      />
      <YourTurnLimitSheet
        visible={limit !== null}
        count={limit?.count ?? 0}
        cap={limit?.cap ?? 0}
        onClose={() => setLimit(null)}
        onOpenChats={() => {
          setLimit(null);
          navigation.navigate('Main', { screen: 'Chat' });
        }}
      />
    </>
  );
};
