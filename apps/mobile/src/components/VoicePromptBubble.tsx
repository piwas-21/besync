/**
 * VoicePromptBubble — Waveform Playback Component
 *
 * Displays a voice prompt with animated waveform visualization,
 * play/pause controls, and duration. Used on profile and discover cards.
 *
 * @module Components
 */

import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  TouchableOpacity,
  Text,
  StyleSheet,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';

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

export function VoicePromptBubble({
  voiceUrl,
  duration,
  promptText,
  size = 'md',
}: VoicePromptBubbleProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const soundRef = useRef<Audio.Sound | null>(null);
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

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const animateWaveform = useCallback(
    (playing: boolean) => {
      if (playing) {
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
          Animated.timing(bar, {
            toValue: barHeights[i]! * 0.5,
            duration: 200,
            useNativeDriver: false,
          }).start();
        });
      }
    },
    [animatedBars, barHeights],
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
      soundRef.current = sound;
      setIsPlaying(true);
      animateWaveform(true);

      sound.setOnPlaybackStatusUpdate((status) => {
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
      setIsPlaying(false);
    }
  }, [isPlaying, voiceUrl, animateWaveform]);

  const isSm = size === 'sm';
  const barWidth = isSm ? 2 : 3;
  const maxBarHeight = isSm ? 16 : 24;

  return (
    <View style={[styles.container, isSm && styles.containerSm]}>
      {promptText && (
        <Text style={[styles.promptText, isSm && styles.promptTextSm]} numberOfLines={1}>
          {promptText}
        </Text>
      )}
      <View style={styles.player}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pause voice prompt' : 'Play voice prompt'}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={togglePlayback}
          style={[styles.playButton, isSm && styles.playButtonSm]}
          activeOpacity={0.7}
        >
          <Ionicons
            name={isPlaying ? 'pause' : 'play'}
            size={isSm ? 14 : 18}
            color="#fff"
          />
        </TouchableOpacity>

        <View style={styles.waveform}>
          {animatedBars.map((bar, i) => {
            const filled = i / WAVEFORM_BARS <= progress;
            return (
              <Animated.View
                key={i}
                style={[
                  styles.bar,
                  {
                    width: barWidth,
                    height: bar.interpolate({
                      inputRange: [0, 1],
                      outputRange: [4, maxBarHeight],
                    }),
                    backgroundColor: filled ? '#8B5CF6' : '#C4B5FD',
                  },
                ]}
              />
            );
          })}
        </View>

        <Text style={[styles.duration, isSm && styles.durationSm]}>
          {formatDuration(duration)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#F5F3FF',
    borderRadius: 16,
    padding: 12,
    marginTop: 8,
  },
  containerSm: {
    padding: 8,
    borderRadius: 12,
  },
  promptText: {
    fontSize: 12,
    color: '#6D28D9',
    fontWeight: '600',
    marginBottom: 6,
  },
  promptTextSm: {
    fontSize: 10,
    marginBottom: 4,
  },
  player: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#8B5CF6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButtonSm: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  waveform: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 24,
  },
  bar: {
    borderRadius: 2,
  },
  duration: {
    fontSize: 12,
    color: '#6D28D9',
    fontWeight: '500',
    minWidth: 32,
    textAlign: 'right',
  },
  durationSm: {
    fontSize: 10,
  },
});
