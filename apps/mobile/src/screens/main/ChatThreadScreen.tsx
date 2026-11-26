/**
 * BeSync Chat Thread Screen
 * Realtime conversation: history, live messages, typing, read state.
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { RootStackParamList } from '../../navigation/types';
import { useAuth } from '../../contexts/AuthContext';
import { useChatThread } from '../../hooks/useChatThread';
import { MessageBubble } from '../../components/chat/MessageBubble';
import {
  emitUserBlocked,
  isUserBlocked,
  subscribeUserBlocked,
} from '../../services/safetyEvents';
import { ReportModal } from '../../components/ReportModal';
import { safetyApi, getSafetyErrorMessage } from '../../api/safety';
import { track } from '../../services/analytics';

type ThreadRoute = RouteProp<RootStackParamList, 'ChatThread'>;
type ThreadNav = NativeStackNavigationProp<RootStackParamList, 'ChatThread'>;
export type SafetyAction = 'report' | 'block';

const MAX_LENGTH = 2000;

export const ChatThreadScreen: React.FC = () => {
  const navigation = useNavigation<ThreadNav>();
  const { params } = useRoute<ThreadRoute>();
  const { user } = useAuth();
  const { conversationId, otherUserId, otherUserName, otherUserPhotoUrl } = params;
  const insets = useSafeAreaInsets();
  const firstMessageTracked = useRef(false);

  const {
    messages,
    isLoading,
    isLoadingMore,
    status,
    isOtherTyping,
    error,
    blockedReason,
    loadMore,
    sendMessage,
    notifyTyping,
  } = useChatThread(conversationId, user?.id);

  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [safetyBlocked, setSafetyBlocked] = useState(() => isUserBlocked(otherUserId));
  const blockInFlight = useRef(false);

  // Blocked/reported elsewhere (e.g. from the public profile screen) while this thread is open.
  useEffect(() => {
    if (!otherUserId) return undefined;
    return subscribeUserBlocked((id) => {
      if (id === otherUserId) setSafetyBlocked(true);
    });
  }, [otherUserId]);

  const unavailableReason = blockedReason ?? (safetyBlocked ? 'You blocked this user.' : null);

  const confirmBlock = useCallback(() => {
    if (!otherUserId) {
      Alert.alert('Error', 'Could not identify this user. Please try again later.');
      return;
    }
    Alert.alert(
      'Block User',
      `Block ${otherUserName}? They won't be able to see your profile or contact you. You can unblock them in Settings.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            if (blockInFlight.current) return;
            blockInFlight.current = true;
            try {
              await safetyApi.blockUser(otherUserId);
              track('block_submitted');
              emitUserBlocked(otherUserId);
              setSafetyBlocked(true);
            } catch (err) {
              Alert.alert(
                'Error',
                getSafetyErrorMessage(err, 'Failed to block user. Please try again.')
              );
            } finally {
              blockInFlight.current = false;
            }
          },
        },
      ]
    );
  }, [otherUserId, otherUserName]);

  const onSafetyAction = useCallback(
    (action: SafetyAction) => {
      setMenuOpen(false);
      if (!otherUserId) {
        Alert.alert('Error', 'Could not identify this user. Please try again later.');
        return;
      }
      if (action === 'report') {
        setReportOpen(true);
      } else {
        confirmBlock();
      }
    },
    [otherUserId, confirmBlock]
  );

  const inputDisabled = !!unavailableReason;

  const handleChange = (text: string) => {
    setDraft(text);
    notifyTyping(text.length > 0);
  };

  const handleSend = async () => {
    if (!draft.trim() || isSending || inputDisabled) return;
    setIsSending(true);
    const text = draft;
    notifyTyping(false);
    // Only once the history has loaded, and only if this user has not written here before.
    const isFirstMessage = !isLoading && messages.every((m) => m.senderId !== user?.id);
    const ok = await sendMessage(text);
    if (ok) {
      setDraft('');
      if (isFirstMessage && !firstMessageTracked.current) {
        firstMessageTracked.current = true;
        track('first_message_sent');
      }
    }
    setIsSending(false);
  };

  const statusText =
    status === 'online' ? null : status === 'connecting' ? 'Connecting...' : 'Offline - reconnecting';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + SPACING.sm }]}>
        <TouchableOpacity
          accessibilityRole="button"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={() => navigation.goBack()}
          accessibilityLabel="Back"
          style={styles.headerButton}
        >
          <Text style={styles.headerIcon}>{'<'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.headerProfile}
          disabled={!otherUserId}
          onPress={() => otherUserId && navigation.navigate('PublicProfile', { userId: otherUserId })}
          accessibilityRole="button"
          accessibilityLabel={`View ${otherUserName}'s profile`}
        >
          {otherUserPhotoUrl ? (
            <Image source={{ uri: otherUserPhotoUrl }} style={styles.avatarImage} accessible={false} importantForAccessibility="no" />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{otherUserName.charAt(0).toUpperCase() || '?'}</Text>
            </View>
          )}
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {otherUserName}
            </Text>
            {isOtherTyping && <Text style={styles.typingText}>typing...</Text>}
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ expanded: menuOpen }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={() => setMenuOpen((o) => !o)}
          accessibilityLabel="More options"
          style={styles.headerButton}
        >
          <Text style={styles.headerIcon}>{'...'}</Text>
        </TouchableOpacity>
      </View>

      {menuOpen && (
        <View style={[styles.menu, { top: insets.top + 56 }]}>
          <TouchableOpacity accessibilityRole="menuitem" style={styles.menuItem} onPress={() => onSafetyAction('report')}>
            <Text style={styles.menuText}>Report</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="menuitem" style={styles.menuItem} onPress={() => onSafetyAction('block')}>
            <Text style={[styles.menuText, styles.menuDanger]}>Block</Text>
          </TouchableOpacity>
        </View>
      )}

      {statusText && !unavailableReason && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{statusText}</Text>
        </View>
      )}

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          style={styles.list}
          data={messages}
          inverted
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => (
            <MessageBubble message={item} isMine={item.senderId === user?.id} />
          )}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            isLoadingMore ? <ActivityIndicator color={COLORS.primary} style={styles.more} /> : null
          }
          ListEmptyComponent={
            <View style={styles.emptyInverted}>
              <Text style={styles.emptyText}>Say hi to {otherUserName}</Text>
            </View>
          }
        />
      )}

      {otherUserId && (
        <ReportModal
          visible={reportOpen}
          onClose={() => setReportOpen(false)}
          onReported={() => {
            setReportOpen(false);
            emitUserBlocked(otherUserId);
            setSafetyBlocked(true);
          }}
          targetUserId={otherUserId}
          targetUserName={otherUserName}
          conversationId={conversationId}
        />
      )}

      {unavailableReason ? (
        <View style={styles.blocked}>
          <Text style={styles.blockedText}>
            This conversation is unavailable. {unavailableReason}
          </Text>
        </View>
      ) : (
        <>
          {error && <Text style={styles.errorText}>{error}</Text>}
          <View style={styles.inputRow}>
            <TextInput
              accessibilityLabel="Message"
              style={styles.input}
              value={draft}
              onChangeText={handleChange}
              placeholder="Message"
              placeholderTextColor={COLORS.textMuted}
              maxLength={MAX_LENGTH}
              multiline
              editable={!inputDisabled}
            />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ disabled: !draft.trim() || isSending || status !== 'online' }}
              style={[
                styles.sendButton,
                (!draft.trim() || isSending || status !== 'online') && styles.sendDisabled,
              ]}
              onPress={handleSend}
              disabled={!draft.trim() || isSending || status !== 'online'}
              accessibilityLabel="Send message"
            >
              <Text style={styles.sendText}>Send</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerButton: { padding: SPACING.sm },
  headerIcon: { color: COLORS.textPrimary, fontSize: FONT_SIZES.xl, fontWeight: '700' },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: SPACING.sm,
  },
  avatarImage: { width: 36, height: 36, borderRadius: 18, marginHorizontal: SPACING.sm },
  avatarText: { color: COLORS.textPrimary, fontWeight: '600', fontSize: FONT_SIZES.md },
  headerProfile: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  headerTitleWrap: { flex: 1 },
  headerTitle: { color: COLORS.textPrimary, fontSize: FONT_SIZES.lg, fontWeight: '600' },
  typingText: { color: COLORS.accent, fontSize: FONT_SIZES.xs },
  menu: {
    position: 'absolute',
    right: SPACING.md,
    zIndex: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    minWidth: 140,
  },
  menuItem: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.md },
  menuText: { color: COLORS.textPrimary, fontSize: FONT_SIZES.md },
  menuDanger: { color: COLORS.error },
  banner: { backgroundColor: COLORS.warning, paddingVertical: 4, alignItems: 'center' },
  bannerText: { color: COLORS.background, fontSize: FONT_SIZES.xs, fontWeight: '600' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { flex: 1 },
  more: { paddingVertical: SPACING.md },
  emptyInverted: { padding: SPACING.xl, alignItems: 'center', transform: [{ scaleY: -1 }] },
  emptyText: { color: COLORS.textSecondary, fontSize: FONT_SIZES.md },
  errorText: {
    color: COLORS.error,
    fontSize: FONT_SIZES.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: 2,
  },
  blocked: {
    padding: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  blockedText: { color: COLORS.textSecondary, fontSize: FONT_SIZES.sm, textAlign: 'center' },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    backgroundColor: COLORS.surface,
    color: COLORS.textPrimary,
    borderRadius: 20,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: FONT_SIZES.md,
  },
  sendButton: {
    marginLeft: SPACING.sm,
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  sendDisabled: { opacity: 0.4 },
  sendText: { color: COLORS.textPrimary, fontWeight: '600', fontSize: FONT_SIZES.md },
});

export default ChatThreadScreen;
