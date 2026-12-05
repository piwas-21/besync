// design: tokens-only
/**
 * VoiceMessage - the body of a voice bubble: play/pause, a progress bar and the duration.
 * Without a playable url (not signed, expired) only the "Voice message" label shows.
 * The native player is only created on the first play tap, so a long thread holds none.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import type { Message } from '../../api';
import { Icon, PressableScale, Text, useTheme } from '../../design';
import type { ColorRole } from '../../design/tokens/colors';
import { minTouchTarget } from '../../design/tokens/layout';
import { t } from '../../i18n';
import { formatClock } from '../../features/chat/voiceRecorderState';
import { claimActivePlayer, releaseActivePlayer } from './activeVoicePlayer';

interface Props {
  message: Pick<Message, 'voiceUrl' | 'voiceDurationSec'>;
  /** The bubble is the user's own (light-on-primary colours). */
  isMine: boolean;
}

/** A presigned url that never loads (expired after about 1 h, or offline) is reported after this. */
export const LOAD_TIMEOUT_MS = 10_000;

/** Share of the clip played, 0..1, safe for a missing or zero duration. */
export function playbackFraction(currentSec: number, totalSec: number): number {
  // Written as a positive test so a NaN duration also counts as unusable.
  const known = totalSec > 0;
  if (!known) return 0;
  return Math.min(1, Math.max(0, currentSec / totalSec));
}

export function VoiceMessage({ message, isMine }: Readonly<Props>) {
  const [started, setStarted] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const ink: ColorRole = isMine ? 'onPrimary' : 'text';
  if (!message.voiceUrl) {
    return (
      <View style={styles.row}>
        <Icon name="microphone" size={20} color={ink} />
        <Text variant="body" color={ink} style={styles.label}>
          {t('chat.voice.label')}
        </Text>
      </View>
    );
  }
  const total = message.voiceDurationSec ?? 0;
  if (!started) {
    return <VoiceRow ink={ink} playing={false} fraction={0} total={total} shown={total} onToggle={() => setStarted(true)} />;
  }
  // A new `attempt` remounts the player: a fresh load that plays (the user asked for it).
  return (
    <VoicePlayer
      key={attempt}
      url={message.voiceUrl}
      durationSec={total}
      ink={ink}
      onRetry={() => setAttempt((n) => n + 1)}
    />
  );
}

interface RowProps {
  ink: ColorRole;
  playing: boolean;
  fraction: number;
  /** Whole clip, seconds (the accessibility label). */
  total: number;
  /** Seconds on the right: elapsed while playing, else the whole clip. */
  shown: number;
  onToggle: () => void;
}

function VoiceRow({ ink, playing, fraction, total, shown, onToggle }: Readonly<RowProps>) {
  const { colors, space, radius } = useTheme();
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={t('chat.voice.a11y', { duration: formatClock(total * 1000) })}
    >
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={playing ? t('chat.voice.pause') : t('chat.voice.play')}
        onPress={onToggle}
        style={styles.play}
      >
        <Icon name={playing ? 'pause' : 'play'} size={24} color={ink} />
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

/** Mounted on the first play tap: creates the native player and starts it. */
function VoicePlayer({
  url,
  durationSec,
  ink,
  onRetry,
}: Readonly<{
  url: string;
  durationSec: number;
  ink: ColorRole;
  onRetry: () => void;
}>) {
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  const [failed, setFailed] = useState(false);
  // Autoplay happens once, for the tap that mounted this player. A later url (a freshly signed
  // one) only swaps the source; it never starts the sound by itself.
  const autoplayed = useRef(false);
  const loaded = useRef(false);
  loaded.current = status.isLoaded;
  const handle = useMemo(() => ({ pause: () => player.pause() }), [player]);

  const play = async () => {
    claimActivePlayer(handle);
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
    } catch {
      // Playing still works on the default audio mode.
    }
    try {
      player.play();
    } catch {
      setFailed(true);
    }
  };

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | null = null;
    if (!autoplayed.current) {
      autoplayed.current = true;
      void play();
      timeout = setTimeout(() => {
        if (!loaded.current) setFailed(true);
      }, LOAD_TIMEOUT_MS);
    }
    return () => {
      if (timeout) clearTimeout(timeout);
      releaseActivePlayer(handle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);

  // Played to the end: back to the start, ready to play again.
  useEffect(() => {
    if (status.didJustFinish) void player.seekTo(0);
  }, [status.didJustFinish, player]);

  if (failed) {
    return (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('chat.voice.playFailed')}
        accessibilityHint={t('chat.voice.retryHint')}
        onPress={onRetry}
        style={styles.failed}
      >
        <Text variant="callout" color={ink}>
          {t('chat.voice.playFailed')}
        </Text>
      </PressableScale>
    );
  }

  const total = status.duration > 0 ? status.duration : durationSec;
  return (
    <VoiceRow
      ink={ink}
      playing={status.playing}
      fraction={playbackFraction(status.currentTime, total)}
      total={total}
      shown={status.playing ? status.currentTime : total}
      onToggle={() => (status.playing ? player.pause() : void play())}
    />
  );
}

const TRACK_HEIGHT = 4;
const TRACK_WIDTH = 120;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { marginLeft: 6 },
  failed: { minHeight: minTouchTarget, justifyContent: 'center' },
  play: { width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  track: { width: TRACK_WIDTH, height: TRACK_HEIGHT, overflow: 'hidden' },
  fill: { height: TRACK_HEIGHT },
});
