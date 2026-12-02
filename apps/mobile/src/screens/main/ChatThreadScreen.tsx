// design: tokens-only
/**
 * BeSync Chat Thread Screen
 * Realtime conversation (history paging, reconnect catch-up, typing, read state: all in
 * useChatThread), the opening context, keyed system messages, starters, the kindness nudge,
 * "Ready to meet? Plan a date" (a Sheet, no new route), close kindly, report and block.
 */

import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { useAuth } from '../../contexts/AuthContext';
import { t } from '../../i18n';
import { useChatThread } from '../../hooks/useChatThread';
import { useDatePlan } from '../../hooks/useDatePlan';
import { chatApi, type CloseMessageKey, type Message } from '../../api/chat';
import { MessageBubble } from '../../components/chat/MessageBubble';
import { SafetySheet } from '../../features/safety/SafetySheet';
import { isUnknownThreadName } from '../../features/chat/threadName';
import { track } from '../../services/analytics';
import { Text, useTheme } from '../../design';
import { CloseKindlySheet } from '../../features/chat/CloseKindlySheet';
import { OpeningContextCard } from '../../features/chat/OpeningContextCard';
import { ReadyToMeetCard } from '../../features/chat/ReadyToMeetCard';
import { SystemMessage } from '../../features/chat/SystemMessage';
import { ThreadComposer } from '../../features/chat/ThreadComposer';
import { ThreadHeader } from '../../features/chat/ThreadHeader';
import {
  recallConversations,
  rememberConversations,
  useThreadConversation,
} from '../../features/chat/conversationStore';
import { markClosed } from '../../features/chat/sectionConversations';
import { buildStarters, hasWritten, isActivePlan, isMyTurn, isReadyToMeet } from '../../features/chat/threadLogic';
import { useThreadSafety } from '../../features/chat/useThreadSafety';
import { PlanDateSheet } from '../../features/dates/PlanDateSheet';

/**
 * The server's refusal text is English; never show it. Known reasons map to a key, anything
 * else gets a neutral localized line.
 */
function blockedReasonText(reason: string): string {
  if (/unmatched|not matched/i.test(reason)) return t('chat.thread.reason.unmatched');
  if (/blocked/i.test(reason)) return t('chat.thread.reason.blocked');
  if (/no longer available|not available/i.test(reason)) return t('chat.thread.reason.unavailable');
  return t('chat.thread.reason.unknown');
}

type ThreadRoute = RouteProp<RootStackParamList, 'ChatThread'>;
type ThreadNav = NativeStackNavigationProp<RootStackParamList, 'ChatThread'>;

export const ChatThreadScreen: React.FC = () => {
  const navigation = useNavigation<ThreadNav>();
  const { params } = useRoute<ThreadRoute>();
  const { user } = useAuth();
  const me = user?.id;
  const { conversationId, otherUserId, otherUserName, otherUserPhotoUrl } = params;
  const insets = useSafeAreaInsets();
  const { colors, space } = useTheme();
  const firstMessageTracked = useRef(false);
  const conversation = useThreadConversation(conversationId);

  const thread = useChatThread(conversationId, me, conversation?.closed ?? false);
  const { messages, isLoading, isLoadingMore, hasMore, status, isOtherTyping, error, blockedReason } = thread;
  const planner = useDatePlan(conversationId, me);
  const safety = useThreadSafety(otherUserId);

  const [menuOpen, setMenuOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeBusy, setCloseBusy] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [closedHere, setClosedHere] = useState(false);

  const unavailableReason = blockedReason
    ? blockedReasonText(blockedReason)
    : safety.safetyBlocked
      ? t('chat.thread.youBlocked')
      : null;
  const closed = thread.closed || closedHere;
  const writable = !unavailableReason && !closed;
  const activePlan = isActivePlan(planner.plan) ? planner.plan : null;
  const showMeetCard = writable && !isLoading && (!!activePlan || isReadyToMeet(messages, me));
  const starters = !isLoading && !hasWritten(messages, me) ? buildStarters(conversation?.openingContext, me) : [];

  const handleSend = useCallback(
    async (text: string): Promise<boolean> => {
      // Only once the history has loaded, and only if this user has not written here before.
      const isFirstMessage = !isLoading && !hasWritten(messages, me);
      const ok = await thread.sendMessage(text);
      if (ok && isFirstMessage && !firstMessageTracked.current) {
        firstMessageTracked.current = true;
        track('first_message_sent');
      }
      return ok;
    },
    [isLoading, messages, me, thread]
  );

  /** Closed here: the thread turns read-only and the remembered list says so too. */
  const markClosedHere = () => {
    setClosedHere(true);
    setCloseOpen(false);
    rememberConversations(markClosed(recallConversations(), conversationId));
  };

  const confirmClose = async (key: CloseMessageKey) => {
    if (closeBusy) return;
    setCloseBusy(true);
    setCloseError(null);
    try {
      await chatApi.closeConversation(conversationId, key);
      markClosedHere();
    } catch (err) {
      if ((err as { response?: { status?: number } } | null)?.response?.status === 404) {
        markClosedHere(); // already closed (maybe by them)
      } else {
        setCloseError(t('chat.close.failed'));
      }
    } finally {
      setCloseBusy(false);
    }
  };

  const renderItem = ({ item }: { item: Message }) =>
    item.systemKey ? (
      <SystemMessage message={item} mine={item.senderId === me} otherName={otherUserName} />
    ) : (
      <MessageBubble message={item} isMine={item.senderId === me} />
    );

  const statusText =
    status === 'online' ? null : status === 'connecting' ? t('chat.thread.connecting') : t('chat.thread.offline');

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ThreadHeader
        topInset={insets.top}
        name={otherUserName}
        photoUrl={otherUserPhotoUrl}
        canOpenProfile={!!otherUserId}
        isTyping={isOtherTyping}
        yourTurn={writable && isMyTurn(messages, me)}
        menuOpen={menuOpen}
        canPlanDate={writable}
        canCloseKindly={writable}
        onBack={() => navigation.goBack()}
        onOpenProfile={() => otherUserId && navigation.navigate('PublicProfile', { userId: otherUserId })}
        onPlanDate={() => setPlanOpen(true)}
        onToggleMenu={() => setMenuOpen((open) => !open)}
        onSafetyAction={(action) => {
          setMenuOpen(false);
          safety.onSafetyAction(action);
        }}
        onCloseKindly={() => {
          setMenuOpen(false);
          setCloseError(null);
          setCloseOpen(true);
        }}
      />

      {statusText && writable ? (
        <View style={{ backgroundColor: colors.warnSoft, paddingVertical: space.xxs, alignItems: 'center' }}>
          <Text variant="caption" color="onWarnSoft">
            {statusText}
          </Text>
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('chat.thread.loading')} />
        </View>
      ) : (
        <FlatList
          style={styles.list}
          data={messages}
          inverted
          keyExtractor={(m) => m.id}
          renderItem={renderItem}
          onEndReached={thread.loadMore}
          onEndReachedThreshold={0.4}
          contentContainerStyle={{ paddingVertical: space.xs }}
          ListFooterComponent={
            <View>
              {isLoadingMore ? (
                <ActivityIndicator color={colors.primary} style={{ paddingVertical: space.md }} />
              ) : null}
              {!hasMore && messages.length > 0 && conversation?.openingContext ? (
                <OpeningContextCard context={conversation.openingContext} me={me} otherName={otherUserName} />
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <View style={[styles.emptyInverted, { padding: space.xl }]}>
              {conversation?.openingContext ? (
                <OpeningContextCard context={conversation.openingContext} me={me} otherName={otherUserName} />
              ) : null}
              <Text variant="body" color="textSecondary">
                {isUnknownThreadName(otherUserName)
                  ? t('chat.thread.sayHiNeutral')
                  : t('chat.thread.sayHi', { name: otherUserName })}
              </Text>
            </View>
          }
        />
      )}

      {otherUserId ? (
        <SafetySheet
          visible={safety.sheetOpen}
          initialStep={safety.initialStep}
          onClose={safety.closeSheet}
          onDone={safety.onDone}
          userId={otherUserId}
          userName={otherUserName}
          conversationId={conversationId}
        />
      ) : null}

      {showMeetCard ? (
        <ReadyToMeetCard plan={activePlan} otherName={otherUserName} onOpen={() => setPlanOpen(true)} />
      ) : null}

      {unavailableReason || closed ? (
        <View
          style={{
            padding: space.md,
            paddingBottom: space.md + insets.bottom,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.border,
            backgroundColor: colors.surface,
          }}
          testID="thread-read-only"
        >
          <Text variant="callout" color="textSecondary" style={styles.centerText}>
            {unavailableReason
              ? t('chat.thread.unavailable', { reason: unavailableReason })
              : t('chat.thread.closedReadOnly')}
          </Text>
        </View>
      ) : (
        <View style={{ paddingBottom: insets.bottom }}>
          <ThreadComposer
            online={status === 'online'}
            error={error}
            starters={starters}
            onTyping={thread.notifyTyping}
            onSend={handleSend}
            conversationId={conversationId}
            onSendVoice={thread.sendVoiceMessage}
          />
        </View>
      )}

      <PlanDateSheet
        visible={planOpen && writable}
        onClose={() => setPlanOpen(false)}
        planner={planner}
        myUserId={me}
        otherName={otherUserName}
      />
      <CloseKindlySheet
        visible={closeOpen}
        name={otherUserName}
        busy={closeBusy}
        error={closeError}
        onClose={() => setCloseOpen(false)}
        onConfirm={(key) => void confirmClose(key)}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  centerText: { textAlign: 'center' },
  list: { flex: 1 },
  emptyInverted: { alignItems: 'center', transform: [{ scaleY: -1 }] },
});
