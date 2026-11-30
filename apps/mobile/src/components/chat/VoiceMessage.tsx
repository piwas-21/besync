// design: tokens-only
/**
 * VoiceMessage - the body of a voice bubble: play/pause, a progress bar and the duration.
 * Without a playable url (not signed, expired) only the "Voice message" label shows.
 */

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import type { Message } from '../../api';
import { Icon, PressableScale, Text, useTheme } from '../../design';
import type { ColorRole } from '../../design/tokens/colors';
import { minTouchTarget } from '../../design/tokens/layout';
import { t } from '../../i18n';
import { formatClock } from '../../features/chat/voiceRecorderState';

interface Props {
  message: Pick<Message, 'voiceUrl' | 'voiceDurationSec'>;
  /** The bubble is the user's own (light-on-primary colours). */
  isMine: boolean;
}

/** Share of the clip played, 0..1, safe for a missing or zero duration. */
export function playbackFraction(currentSec: number, totalSec: number): number {
  if (!(totalSec > 0)) return 0;
  return Math.min(1, Math.max(0, currentSec / totalSec));
}

export function VoiceMessage({ message, isMine }: Props) {
  const ink: ColorRole = isMine ? 'onPrimary' : 'text';
  if (!message.voiceUrl) {
    return (
      <View style={styles.row}>
        <Icon name="mic" size={18} color={ink} />
        <Text variant="body" color={ink} style={styles.label}>
          {t('chat.voice.label')}
        </Text>
      </View>
    );
  }
  return <VoicePlayer url={message.voiceUrl} durationSec={message.voiceDurationSec} ink={ink} />;
}

function VoicePlayer({ url, durationSec, ink }: { url: string; durationSec?: number; ink: ColorRole }) {
  const { colors, space, radius } = useTheme();
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  const total = status.duration > 0 ? status.duration : (durationSec ?? 0);
  const fraction = playbackFraction(status.currentTime, total);
  const shown = status.playing ? status.currentTime : total;

  // Played to the end: back to the start, ready to play again.
  useEffect(() => {
    if (status.didJustFinish) void player.seekTo(0);
  }, [status.didJustFinish, player]);

  const toggle = async () => {
    if (status.playing) {
      player.pause();
      return;
    }
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
    } catch {
      // Playing still works on the default audio mode.
    }
    player.play();
  };

  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={t('chat.voice.a11y', { duration: formatClock(total * 1000) })}
    >
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={status.playing ? t('chat.voice.pause') : t('chat.voice.play')}
        onPress={() => void toggle()}
        style={styles.play}
      >
        <Icon name={status.playing ? 'pause' : 'play'} size={22} color={ink} />
      </PressableScale>
      <View style={[styles.track, { backgroundColor: colors.borderStrong, borderRadius: radius.full, marginHorizontal: space.xs }]}>
        <View style={[styles.fill, { width: `${fraction * 100}%`, backgroundColor: colors[ink], borderRadius: radius.full }]} />
      </View>
      <Text variant="caption" color={ink}>
        {formatClock(shown * 1000)}
      </Text>
    </View>
  );
}

const TRACK_HEIGHT = 4;
const TRACK_WIDTH = 120;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { marginLeft: 6 },
  play: { width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  track: { width: TRACK_WIDTH, height: TRACK_HEIGHT, overflow: 'hidden' },
  fill: { height: TRACK_HEIGHT },
});
