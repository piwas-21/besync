import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { checkKindness } from '../coach/kindness';
import type { KindnessReason } from '../coach/types';
import { Button, Icon, PressableScale, Text, useTheme } from '../../design';
import { minTouchTarget } from '../../design/tokens/layout';
import { getLocale, t } from '../../i18n';
import { KindnessNudge } from './KindnessNudge';
import { Starters } from './Starters';
import { useVoiceRecorder, type VoiceSend } from './useVoiceRecorder';
import { VoicePermissionPanel, VoiceRecorderBar } from './VoiceRecorderBar';

const MAX_LENGTH = 2000;

interface Props {
  conversationId: string;
  /** The socket is online (sending needs it). */
  online: boolean;
  error: string | null;
  starters: string[];
  onTyping: (isTyping: boolean) => void;
  /** Sends the text; resolves true when it went out (the draft is then cleared). */
  onSend: (text: string) => Promise<boolean>;
  /** Sends an uploaded voice message; resolves true when it went out. */
  onSendVoice: (voice: VoiceSend) => Promise<boolean>;
}

/**
 * Message composer. Before sending, the on-device kindness check may ask "Are you sure?";
 * it never blocks: "Send anyway" sends the same text. Nothing about the check leaves the phone.
 */
export function ThreadComposer({ conversationId, online, error, starters, onTyping, onSend, onSendVoice }: Props) {
  const { colors, space, radius, type } = useTheme();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [nudge, setNudge] = useState<KindnessReason | null>(null);

  const voice = useVoiceRecorder({ conversationId, onSend: onSendVoice });
  const canSend = !!draft.trim() && !sending && online;
  const showMic = draft.length === 0;
  const micOff = !online || voice.phase === 'starting';
  const voiceActive = voice.phase === 'recording' || voice.phase === 'sending';

  const change = (text: string) => {
    setDraft(text);
    setNudge(null);
    onTyping(text.length > 0);
  };

  const send = async (checked: boolean) => {
    if (!canSend) return;
    if (!checked) {
      const result = checkKindness(draft, getLocale());
      if (result.nudge && result.reason) {
        setNudge(result.reason);
        return;
      }
    }
    setNudge(null);
    setSending(true);
    onTyping(false);
    const ok = await onSend(draft);
    if (ok) setDraft('');
    setSending(false);
  };

  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.surface }}>
      {draft.length === 0 && !voiceActive ? <Starters starters={starters} onPick={change} /> : null}
      {nudge ? (
        <KindnessNudge reason={nudge} onSendAnyway={() => void send(true)} onEdit={() => setNudge(null)} />
      ) : null}
      {voice.phase === 'prePermission' || voice.phase === 'denied' ? (
        <VoicePermissionPanel
          phase={voice.phase}
          onAllow={() => void voice.allow()}
          onNotNow={voice.dismiss}
          onOpenSettings={voice.openSettings}
        />
      ) : null}
      {voice.undoable ? (
        <View
          testID="voice-discarded"
          accessibilityLiveRegion="polite"
          style={[styles.row, { paddingHorizontal: space.md, paddingTop: space.xxs, justifyContent: 'space-between', alignItems: 'center' }]}
        >
          <Text variant="callout" color="textSecondary">
            {t('chat.voice.discarded')}
          </Text>
          <Button
            label={t('chat.voice.undo')}
            accessibilityLabel={t('chat.voice.undoLabel')}
            variant="quiet"
            size="sm"
            onPress={voice.undo}
          />
        </View>
      ) : null}
      {voice.notice ? (
        <Text variant="caption" color="danger" accessibilityRole="alert" style={{ paddingHorizontal: space.md, paddingTop: space.xxs }}>
          {voice.notice}
        </Text>
      ) : null}
      {error ? (
        <Text variant="caption" color="danger" accessibilityRole="alert" style={{ paddingHorizontal: space.md, paddingTop: space.xxs }}>
          {error}
        </Text>
      ) : null}
      {voiceActive ? (
        <VoiceRecorderBar
          phase={voice.phase}
          elapsedMs={voice.elapsedMs}
          onStop={() => void voice.stop()}
          onCancel={() => void voice.cancel()}
        />
      ) : (
      <View style={[styles.row, { padding: space.xs }]}>
        <TextInput
          accessibilityLabel={t('chat.composer.message')}
          style={[
            styles.input,
            {
              backgroundColor: colors.surfaceMuted,
              color: colors.text,
              borderRadius: radius.lg,
              paddingHorizontal: space.md,
              paddingVertical: space.xs,
              fontSize: type.body.fontSize,
              minHeight: minTouchTarget,
            },
          ]}
          value={draft}
          onChangeText={(text) => {
            voice.dismiss();
            change(text);
          }}
          placeholder={t('chat.composer.message')}
          placeholderTextColor={colors.textMuted}
          maxLength={MAX_LENGTH}
          multiline
        />
        {showMic ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('chat.voice.record')}
            accessibilityState={{ disabled: micOff }}
            disabled={micOff}
            onPress={() => void voice.start()}
            style={[
              styles.send,
              {
                marginLeft: space.xs,
                borderRadius: radius.full,
                backgroundColor: colors.primary,
                opacity: micOff ? 0.4 : 1,
              },
            ]}
          >
            <Icon name="microphone" size={20} color="onPrimary" />
          </PressableScale>
        ) : (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('chat.composer.send')}
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={() => void send(false)}
            style={[
              styles.send,
              {
                marginLeft: space.xs,
                borderRadius: radius.full,
                backgroundColor: colors.primary,
                opacity: canSend ? 1 : 0.4,
              },
            ]}
          >
            <Icon name="send" size={20} color="onPrimary" />
          </PressableScale>
        )}
      </View>
      )}
    </View>
  );
}

const INPUT_MAX_HEIGHT = 120;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  input: { flex: 1, maxHeight: INPUT_MAX_HEIGHT },
  send: { width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
});
