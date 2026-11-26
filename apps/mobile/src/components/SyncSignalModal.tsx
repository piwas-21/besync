/**
 * Sync Signal Modal
 *
 * Lets the user send a Sync Signal (an intentional "super like" with a short
 * message). Validation and error copy come from pure helpers in utils/syncSignal.
 * Calm by design: no urgency, no streaks, no countdowns.
 */

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../constants';
import { syncSignalApi, RemainingSyncSignals } from '../api/syncSignal';
import {
  validateSignalMessage,
  mapSyncSignalError,
  SyncSignalErrorInfo,
  MAX_SIGNAL_MESSAGE_LENGTH,
  MIN_SIGNAL_MESSAGE_LENGTH,
} from '../utils/syncSignal';

interface SyncSignalModalProps {
  visible: boolean;
  onClose: () => void;
  targetUserId: string;
  targetUserName?: string;
  /** Called after the signal was accepted. */
  onSent: () => void;
  /** Called when the server says the profile is gone (404); the caller removes it from the deck. */
  onProfileUnavailable: () => void;
  onOpenPremium: () => void;
  onOpenVerification: () => void;
}

export const SyncSignalModal: React.FC<SyncSignalModalProps> = ({
  visible,
  onClose,
  targetUserId,
  targetUserName = 'this person',
  onSent,
  onProfileUnavailable,
  onOpenPremium,
  onOpenVerification,
}) => {
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [remaining, setRemaining] = useState<RemainingSyncSignals | null>(null);
  const [errorInfo, setErrorInfo] = useState<SyncSignalErrorInfo | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setMessage('');
    setErrorInfo(null);
    setTouched(false);
    syncSignalApi
      .getRemaining()
      .then((r) => {
        if (!cancelled) setRemaining(r);
      })
      .catch(() => {
        if (!cancelled) setRemaining(null);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, targetUserId]);

  const validation = validateSignalMessage(message);
  const showValidationError = touched && !validation.valid;

  const handleSend = async () => {
    setTouched(true);
    if (!validation.valid || submitting) return;
    setSubmitting(true);
    setErrorInfo(null);
    try {
      await syncSignalApi.send(targetUserId, validation.trimmed);
      onSent();
    } catch (err) {
      const info = mapSyncSignalError(err, { isPremium: remaining?.isPremium });
      setErrorInfo(info);
    } finally {
      setSubmitting(false);
    }
  };

  const handleErrorAction = () => {
    if (!errorInfo) return;
    if (errorInfo.action === 'premium') onOpenPremium();
    else if (errorInfo.action === 'verification') onOpenVerification();
    else if (errorInfo.action === 'removeProfile') onProfileUnavailable();
  };

  const hasLink = errorInfo?.action === 'premium' || errorInfo?.action === 'verification';
  const profileGone = errorInfo?.action === 'removeProfile';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <Text style={styles.title}>Send a Sync Signal</Text>
          <Text style={styles.subtitle}>
            Tell {targetUserName} what caught your attention. A thoughtful note goes a long way.
          </Text>
          {remaining && (
            <Text style={styles.remaining}>
              {remaining.remaining} of {remaining.dailyLimit} left today
            </Text>
          )}

          <TextInput
            style={styles.input}
            value={message}
            onChangeText={setMessage}
            onBlur={() => setTouched(true)}
            placeholder={`Why are you reaching out? (at least ${MIN_SIGNAL_MESSAGE_LENGTH} characters)`}
            placeholderTextColor={COLORS.textSecondary}
            multiline
            maxLength={MAX_SIGNAL_MESSAGE_LENGTH + 100}
            editable={!submitting}
            accessibilityLabel="Sync Signal message"
          />
          <Text
            style={[
              styles.counter,
              validation.length > MAX_SIGNAL_MESSAGE_LENGTH && styles.counterOver,
            ]}
          >
            {validation.length}/{MAX_SIGNAL_MESSAGE_LENGTH}
          </Text>
          {showValidationError && <Text style={styles.error}>{validation.error}</Text>}

          {errorInfo && (
            <View style={styles.errorBox}>
              <Text style={styles.error}>{errorInfo.message}</Text>
              {hasLink && (
                <TouchableOpacity onPress={handleErrorAction} accessibilityRole="link">
                  <Text style={styles.link}>{errorInfo.actionLabel}</Text>
                </TouchableOpacity>
              )}
              {profileGone && (
                <TouchableOpacity onPress={handleErrorAction} accessibilityRole="button">
                  <Text style={styles.link}>Continue</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          <View style={styles.buttons}>
            <TouchableOpacity accessibilityRole="button" style={styles.cancelButton} onPress={onClose} disabled={submitting}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ disabled: !validation.valid || submitting || profileGone }}
              style={[styles.sendButton, (!validation.valid || submitting || profileGone) && styles.sendDisabled]}
              onPress={handleSend}
              disabled={!validation.valid || submitting || profileGone}
              accessibilityLabel="Send Sync Signal"
            >
              {submitting ? (
                <ActivityIndicator color={COLORS.textPrimary} />
              ) : (
                <Text style={styles.sendText}>Send</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: SPACING.lg,
  },
  title: { fontSize: FONT_SIZES.xl, fontWeight: '700', color: COLORS.textPrimary },
  subtitle: { fontSize: FONT_SIZES.sm, color: COLORS.textSecondary, marginTop: SPACING.xs },
  remaining: { fontSize: FONT_SIZES.sm, color: COLORS.textSecondary, marginTop: SPACING.sm },
  input: {
    minHeight: 100,
    marginTop: SPACING.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.md,
    textAlignVertical: 'top',
  },
  counter: { alignSelf: 'flex-end', marginTop: SPACING.xs, fontSize: FONT_SIZES.xs, color: COLORS.textSecondary },
  counterOver: { color: COLORS.error },
  error: { fontSize: FONT_SIZES.sm, color: COLORS.error, marginTop: SPACING.xs },
  errorBox: { marginTop: SPACING.sm },
  link: { fontSize: FONT_SIZES.sm, color: COLORS.primary, marginTop: SPACING.xs, textDecorationLine: 'underline' },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: SPACING.lg },
  cancelButton: { paddingVertical: SPACING.sm, paddingHorizontal: SPACING.lg },
  cancelText: { color: COLORS.textSecondary, fontSize: FONT_SIZES.md },
  sendButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    minWidth: 90,
    alignItems: 'center',
  },
  sendDisabled: { opacity: 0.5 },
  sendText: { color: COLORS.textPrimary, fontSize: FONT_SIZES.md, fontWeight: '600' },
});

export default SyncSignalModal;
