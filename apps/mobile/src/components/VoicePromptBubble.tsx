// design: tokens-only
/**
 * VoicePromptBubble — Waveform Playback Component
 *
 * Displays a voice prompt with animated waveform visualization,
 * play/pause controls, and duration. Used on profile and discover cards.
 *
 * @module Components
 */

import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { View, Animated } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Icon, PressableScale, Text, useTheme } from '../design';
import { t } from '../i18n';
import { claimActivePlayer, releaseActivePlayer } from './chat/activeVoicePlayer';
import { LOAD_TIMEOUT_MS } from './chat/VoiceMessage';
import { useVoiceWaveform, WAVEFORM_BARS } from './useVoiceWaveform';

interface VoicePromptBubbleProps {
  /** URL to the voice audio file */
  voiceUrl: string;
  /** Duration in seconds */
  duration: number;
  /** Optional prompt text to display above the waveform */
  promptText?: string;
  /** Size variant */
  size?: 'sm' | 'md';
}

const PLAY_SIZE = { sm: 32, md: 44 } as const;
const BAR_WIDTH = { sm: 2, md: 3 } as const;
const MAX_BAR_HEIGHT = { sm: 16, md: 24 } as const;
const MIN_BAR_HEIGHT = 4;
/** Stable keys for the fixed set of waveform bars. */
const BAR_IDS = Array.from({ length: WAVEFORM_BARS }, (_, n) => `bar-${n}`);

const formatDuration = (secs: number) => {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
};

/**
 * The native player is only created on the first play tap (a deck of cards holds none), and it is
 * released by expo-audio when the card goes away. A new url puts the card back to rest; a failed
 * player is replaced (not reused) on the next tap, because expo-audio does not recover a player
 * that failed to load.
 */
export function VoicePromptBubble(props: Readonly<VoicePromptBubbleProps>) {
  const [startedUrl, setStartedUrl] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  if (startedUrl !== props.voiceUrl) {
    return <BubbleBody {...props} playing={false} progress={0} failed={false} onToggle={() => setStartedUrl(props.voiceUrl)} />;
  }
  return <ActiveBubble key={`${props.voiceUrl}|${attempt}`} {...props} onRetry={() => setAttempt((n) => n + 1)} />;
}

/** Mounted on a play tap: creates the player, starts it and mirrors its status. */
function ActiveBubble({ onRetry, ...props }: VoicePromptBubbleProps & { onRetry: () => void }) {
  const player = useAudioPlayer(props.voiceUrl);
  const status = useAudioPlayerStatus(player);
  const [playThrew, setPlayThrew] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const autoplayed = useRef(false);
  const handle = useMemo(() => ({ pause: () => player.pause() }), [player]);

  const play = useCallback(() => {
    claimActivePlayer(handle);
    try {
      player.play();
    } catch (err) {
      console.error('Playback failed:', err);
      setPlayThrew(true);
    }
  }, [player, handle]);

  // The tap that mounted this player is the request to play.
  useEffect(() => {
    if (autoplayed.current) return;
    autoplayed.current = true;
    play();
    return undefined;
  }, [play]);

  useEffect(() => () => releaseActivePlayer(handle), [handle]);

  // A presigned url that never loads (expired, offline) is reported after a while. Only the first
  // load is timed: on Android isLoaded drops while a playing clip rebuffers, which is not a failure.
  const loadedOnce = useRef(false);
  useEffect(() => {
    if (status.isLoaded) {
      loadedOnce.current = true;
      setTimedOut(false);
      return undefined;
    }
    if (loadedOnce.current) return undefined;
    const timeout = setTimeout(() => setTimedOut(true), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [status.isLoaded]);

  // Played to the end: back to the start, ready to play again.
  useEffect(() => {
    if (status.didJustFinish) void Promise.resolve(player.seekTo(0)).catch(() => undefined);
  }, [status.didJustFinish, player]);

  const failed = playThrew || timedOut || Boolean(status.error);
  const playing = status.playing && !failed;
  const progress =
    status.duration > 0 && !status.didJustFinish ? Math.min(1, Math.max(0, status.currentTime / status.duration)) : 0;
  // A failed player is thrown away: the next tap mounts a fresh one that plays.
  const onToggle = () => {
    if (failed) return onRetry();
    return playing ? player.pause() : play();
  };
  return <BubbleBody {...props} playing={playing} progress={progress} failed={failed} onToggle={onToggle} />;
}

interface BodyProps extends VoicePromptBubbleProps {
  playing: boolean;
  /** Share of the clip played, 0..1. */
  progress: number;
  /** The clip could not be loaded or played; the next tap tries again. */
  failed: boolean;
  onToggle: () => void;
}

function BubbleBody({ voiceUrl, duration, promptText, size = 'md', playing: isPlaying, progress, failed, onToggle }: Readonly<BodyProps>) {
  const { colors, radius, space, reduceMotion } = useTheme();
  const animatedBars = useVoiceWaveform(voiceUrl, isPlaying, reduceMotion);

  const isSm = size === 'sm';
  const playSize = PLAY_SIZE[size];

  return (
    <View
      style={{
        backgroundColor: colors.primarySoft,
        borderRadius: isSm ? radius.sm : radius.md,
        padding: isSm ? space.xs : space.sm,
        marginTop: space.xs,
      }}
    >
      {promptText ? (
        <Text variant={isSm ? 'caption' : 'label'} color="onPrimarySoft" numberOfLines={1} style={{ marginBottom: space.xs }}>
          {promptText}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t(isPlaying ? 'voice.pause' : 'voice.play')}
          accessibilityHint={failed ? t('chat.voice.retryHint') : undefined}
          hitSlop={space.xs}
          onPress={onToggle}
          style={{
            width: playSize,
            height: playSize,
            borderRadius: radius.full,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={isPlaying ? 'pause' : 'play'} size={isSm ? 16 : 20} color="onPrimary" />
        </PressableScale>

        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            height: MAX_BAR_HEIGHT[size],
            marginHorizontal: space.xs,
          }}
        >
          {BAR_IDS.map((id, i) => {
            const bar = animatedBars[i];
            const filled = i / WAVEFORM_BARS <= progress;
            return (
              <Animated.View
                key={id}
                style={{
                  width: BAR_WIDTH[size],
                  marginRight: space.xxs / 2,
                  borderRadius: radius.sm,
                  height: bar.interpolate({
                    inputRange: [0, 1],
                    outputRange: [MIN_BAR_HEIGHT, MAX_BAR_HEIGHT[size]],
                  }),
                  backgroundColor: filled ? colors.primary : colors.borderStrong,
                }}
              />
            );
          })}
        </View>

        <Text variant="caption" color="onPrimarySoft" style={{ minWidth: space.xxl, textAlign: 'right' }}>
          {formatDuration(duration)}
        </Text>
      </View>
      {failed ? (
        <Text variant="caption" color="onPrimarySoft" accessibilityRole="alert" style={{ marginTop: space.xs }}>
          {t('chat.voice.playFailed')}
        </Text>
      ) : null}
    </View>
  );
}
