import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button, Icon, PressableScale, Text, useTheme } from '../../design';
import { minTouchTarget } from '../../design/tokens/layout';
import { t } from '../../i18n';
import { formatClock, type VoicePhase } from './voiceRecorderState';

interface Props {
  phase: VoicePhase;
  elapsedMs: number;
  onStop: () => void;
  onCancel: () => void;
}

/** Replaces the text row while recording (timer, cancel, stop and send) and while the upload runs. */
export function VoiceRecorderBar({ phase, elapsedMs, onStop, onCancel }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();

  if (phase === 'sending') {
    return (
      <View style={[styles.row, { padding: space.sm }]} accessibilityLiveRegion="polite">
        <ActivityIndicator color={colors.primary} />
        <Text variant="callout" color="textSecondary" style={{ marginLeft: space.sm }}>
          {t('chat.voice.sending')}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.row, { padding: space.xs }]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('chat.voice.cancel')}
        onPress={onCancel}
        style={styles.round}
      >
        <Icon name="delete" size={20} color="textSecondary" />
      </PressableScale>
      <View style={[styles.timer, { marginHorizontal: space.xs }]}>
        <View style={[styles.dot, { backgroundColor: colors.danger, marginRight: space.xs }]} />
        <Text variant="headline" accessibilityLabel={t('chat.voice.recording', { time: formatClock(elapsedMs) })}>
          {formatClock(elapsedMs)}
        </Text>
      </View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('chat.voice.stopSend')}
        onPress={onStop}
        style={[styles.round, { borderRadius: radius.full, backgroundColor: colors.primary }]}
      >
        <Icon name="send" size={20} color="onPrimary" />
      </PressableScale>
    </View>
  );
}

interface PanelProps {
  phase: 'prePermission' | 'denied';
  onAllow: () => void;
  onNotNow: () => void;
  onOpenSettings: () => void;
}

/** Before the first recording: say why the microphone is needed; after a refusal: how to turn it on. */
export function VoicePermissionPanel({ phase, onAllow, onNotNow, onOpenSettings }: Readonly<PanelProps>) {
  const { space } = useTheme();
  const asking = phase === 'prePermission';
  return (
    <View style={{ paddingHorizontal: space.md, paddingTop: space.sm }} testID="voice-permission">
      <Text variant="headline" accessibilityRole="header">
        {asking ? t('chat.voice.prePermissionTitle') : t('chat.voice.deniedTitle')}
      </Text>
      <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs }}>
        {asking ? t('chat.voice.prePermissionBody') : t('chat.voice.deniedBody')}
      </Text>
      <View style={[styles.actions, { marginTop: space.xs, gap: space.xs }]}>
        <Button
          label={asking ? t('chat.voice.allow') : t('chat.voice.openSettings')}
          size="sm"
          onPress={asking ? onAllow : onOpenSettings}
        />
        <Button label={t('chat.voice.notNow')} size="sm" variant="quiet" onPress={onNotNow} />
      </View>
    </View>
  );
}

const DOT = 10;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  round: { width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  timer: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap' },
});
