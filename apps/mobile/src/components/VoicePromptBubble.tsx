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

const WAVEFORM_BARS = 20;
const PLAY_SIZE = { sm: 32, md: 44 } as const;
const BAR_WIDTH = { sm: 2, md: 3 } as const;
const MAX_BAR_HEIGHT = { sm: 16, md: 24 } as const;
const MIN_BAR_HEIGHT = 4;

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
export function VoicePromptBubble(props: VoicePromptBubbleProps) {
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
  const onToggle = () => (failed ? onRetry() : playing ? player.pause() : play());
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

function BubbleBody({ voiceUrl, duration, promptText, size = 'md', playing: isPlaying, progress, failed, onToggle }: BodyProps) {
  const { colors, radius, space, reduceMotion } = useTheme();
  const mountedRef = useRef(true);
  const wasPlaying = useRef(false);
  const animatedBars = useRef(
    Array.from({ length: WAVEFORM_BARS }, () => new Animated.Value(0.3)),
  ).current;

  // Generate deterministic "waveform" pattern from URL hash
  const barHeights = useRef(
    Array.from({ length: WAVEFORM_BARS }, (_, i) => {
      const seed = voiceUrl.charCodeAt(i % voiceUrl.length) || 50;
      return 0.3 + (seed % 70) / 100;
    }),
  ).current;

  // The card can go away while the waveform loops: stop it.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      animatedBars.forEach((bar) => bar.stopAnimation());
    };
  }, [animatedBars]);

  const animateWaveform = useCallback(
    (playing: boolean) => {
      if (playing && reduceMotion) {
        // No looping motion: show the waveform at rest while playing (progress still fills it).
        animatedBars.forEach((bar, i) => bar.setValue(barHeights[i]!));
      } else if (playing) {
        const animations = animatedBars.map((bar, i) =>
          Animated.loop(
            Animated.sequence([
              Animated.timing(bar, {
                toValue: barHeights[i]!,
                duration: 300 + (i % 5) * 100,
                useNativeDriver: false,
              }),
              Animated.timing(bar, {
                toValue: 0.2,
                duration: 300 + (i % 3) * 100,
                useNativeDriver: false,
              }),
            ]),
          ),
        );
        Animated.parallel(animations).start();
      } else {
        animatedBars.forEach((bar, i) => {
          bar.stopAnimation();
          if (reduceMotion || !mountedRef.current) {
            bar.setValue(barHeights[i]! * 0.5);
            return;
          }
          Animated.timing(bar, {
            toValue: barHeights[i]! * 0.5,
            duration: 200,
            useNativeDriver: false,
          }).start();
        });
      }
    },
    [animatedBars, barHeights, reduceMotion],
  );

  // Only a change of the playing state moves the waveform (a card at rest keeps its first look).
  useEffect(() => {
    if (wasPlaying.current === isPlaying) return;
    wasPlaying.current = isPlaying;
    animateWaveform(isPlaying);
  }, [isPlaying, animateWaveform]);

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
          {animatedBars.map((bar, i) => {
            const filled = i / WAVEFORM_BARS <= progress;
            return (
              <Animated.View
                key={i}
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
