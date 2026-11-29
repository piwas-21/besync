import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { checkKindness } from '../coach/kindness';
import type { KindnessReason } from '../coach/types';
import { Icon, PressableScale, Text, useTheme } from '../../design';
import { minTouchTarget } from '../../design/tokens/layout';
import { getLocale, t } from '../../i18n';
import { KindnessNudge } from './KindnessNudge';
import { Starters } from './Starters';

const MAX_LENGTH = 2000;

interface Props {
  /** The socket is online (sending needs it). */
  online: boolean;
  error: string | null;
  starters: string[];
  onTyping: (isTyping: boolean) => void;
  /** Sends the text; resolves true when it went out (the draft is then cleared). */
  onSend: (text: string) => Promise<boolean>;
}

/**
 * Message composer. Before sending, the on-device kindness check may ask "Are you sure?";
 * it never blocks: "Send anyway" sends the same text. Nothing about the check leaves the phone.
 */
export function ThreadComposer({ online, error, starters, onTyping, onSend }: Props) {
  const { colors, space, radius, type } = useTheme();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [nudge, setNudge] = useState<KindnessReason | null>(null);

  const canSend = !!draft.trim() && !sending && online;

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
      {draft.length === 0 ? <Starters starters={starters} onPick={change} /> : null}
      {nudge ? (
        <KindnessNudge reason={nudge} onSendAnyway={() => void send(true)} onEdit={() => setNudge(null)} />
      ) : null}
      {error ? (
        <Text variant="caption" color="danger" accessibilityRole="alert" style={{ paddingHorizontal: space.md, paddingTop: space.xxs }}>
          {error}
        </Text>
      ) : null}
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
          onChangeText={change}
          placeholder={t('chat.composer.message')}
          placeholderTextColor={colors.textMuted}
          maxLength={MAX_LENGTH}
          multiline
        />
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
      </View>
    </View>
  );
}

const INPUT_MAX_HEIGHT = 120;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  input: { flex: 1, maxHeight: INPUT_MAX_HEIGHT },
  send: { width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
});
