// design: tokens-only
/**
 * BeSync Chat Thread Screen
 * Realtime conversation (history paging, reconnect catch-up, typing, read state: all in
 * useChatThread), the opening context, keyed system messages, starters, the kindness nudge,
 * "Ready to meet? Plan a date" (a Sheet, no new route), close kindly, report and block.
 */

import React, { useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { useAuth } from '../../contexts/AuthContext';
import { useChatThread } from '../../hooks/useChatThread';
import { useDatePlan } from '../../hooks/useDatePlan';
import { SafetySheet } from '../../features/safety/SafetySheet';
import { track } from '../../services/analytics';
import { Text, useTheme } from '../../design';
import { CloseKindlySheet } from '../../features/chat/CloseKindlySheet';
import { ReadyToMeetCard } from '../../features/chat/ReadyToMeetCard';
import { ThreadComposer } from '../../features/chat/ThreadComposer';
import { ThreadHeader } from '../../features/chat/ThreadHeader';
import { ThreadMessageList } from '../../features/chat/ThreadMessageList';
import { ThreadReadOnlyBar } from '../../features/chat/ThreadReadOnlyBar';
import { useThreadConversation } from '../../features/chat/conversationStore';
import { buildStarters, hasWritten, isActivePlan, isMyTurn, isReadyToMeet } from '../../features/chat/threadLogic';
import { connectionStatusText, unavailableReasonText } from '../../features/chat/threadStatusText';
import { useCloseKindly } from '../../features/chat/useCloseKindly';
import { useThreadSafety } from '../../features/chat/useThreadSafety';
import { PlanDateSheet } from '../../features/dates/PlanDateSheet';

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
  const close = useCloseKindly(conversationId);

  const [menuOpen, setMenuOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);

  const unavailableReason = unavailableReasonText(blockedReason, safety.safetyBlocked);
  const closed = thread.closed || close.closedHere;
  const writable = !unavailableReason && !closed;
  const activePlan = isActivePlan(planner.plan) ? planner.plan : null;
  const showMeetCard = writable && !isLoading && (!!activePlan || isReadyToMeet(messages, me));
  const starters = !isLoading && !hasWritten(messages, me) ? buildStarters(conversation?.openingContext, me) : [];
  const statusText = connectionStatusText(status);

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
          close.openCloseSheet();
        }}
      />

      {statusText && writable ? (
        <View style={{ backgroundColor: colors.warnSoft, paddingVertical: space.xxs, alignItems: 'center' }}>
          <Text variant="caption" color="onWarnSoft">
            {statusText}
          </Text>
        </View>
      ) : null}

      <ThreadMessageList
        messages={messages}
        me={me}
        otherName={otherUserName}
        openingContext={conversation?.openingContext}
        isLoading={isLoading}
        isLoadingMore={isLoadingMore}
        hasMore={hasMore}
        onLoadMore={thread.loadMore}
      />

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
        <ThreadReadOnlyBar reason={unavailableReason} bottomInset={insets.bottom} />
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
        visible={close.closeOpen}
        name={otherUserName}
        busy={close.closeBusy}
        error={close.closeError}
        onClose={close.dismissCloseSheet}
        onConfirm={(key) => void close.confirmClose(key)}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
});
