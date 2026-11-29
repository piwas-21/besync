// design: tokens-only
/**
 * VoicePromptBubble — Waveform Playback Component
 *
 * Displays a voice prompt with animated waveform visualization,
 * play/pause controls, and duration. Used on profile and discover cards.
 *
 * @module Components
 */

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { View, Animated } from 'react-native';
import { Audio } from 'expo-av';
import { Icon, PressableScale, Text, useTheme } from '../design';
import { t } from '../i18n';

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

export function VoicePromptBubble({
  voiceUrl,
  duration,
  promptText,
  size = 'md',
}: VoicePromptBubbleProps) {
  const { colors, radius, space, reduceMotion } = useTheme();
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const soundRef = useRef<Audio.Sound | null>(null);
  const mountedRef = useRef(true);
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

  // The card can go away while a sound plays or the waveform loops: stop both.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      animatedBars.forEach((bar) => bar.stopAnimation());
      void soundRef.current?.unloadAsync().catch(() => undefined);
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

  const togglePlayback = useCallback(async () => {
    if (isPlaying && soundRef.current) {
      await soundRef.current.pauseAsync();
      setIsPlaying(false);
      animateWaveform(false);
      return;
    }

    try {
      if (soundRef.current) {
        await soundRef.current.unloadAsync();
      }

      const { sound } = await Audio.Sound.createAsync(
        { uri: voiceUrl },
        { shouldPlay: true },
      );
      if (!mountedRef.current) {
        // The card went away while the sound was loading: do not leave it playing.
        void sound.unloadAsync().catch(() => undefined);
        return;
      }
      soundRef.current = sound;
      setIsPlaying(true);
      animateWaveform(true);

      sound.setOnPlaybackStatusUpdate((status) => {
        if (!mountedRef.current) return;
        if (status.isLoaded) {
          if (status.durationMillis) {
            setProgress(
              status.positionMillis / status.durationMillis,
            );
          }
          if (status.didJustFinish) {
            setIsPlaying(false);
            setProgress(0);
            animateWaveform(false);
          }
        }
      });
    } catch (err) {
      console.error('Playback failed:', err);
      if (mountedRef.current) setIsPlaying(false);
    }
  }, [isPlaying, voiceUrl, animateWaveform]);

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
          hitSlop={space.xs}
          onPress={togglePlayback}
          style={{
            width: playSize,
            height: playSize,
            borderRadius: radius.full,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={isPlaying ? 'pause' : 'play'} size={isSm ? 14 : 18} color="onPrimary" />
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
    </View>
  );
}
