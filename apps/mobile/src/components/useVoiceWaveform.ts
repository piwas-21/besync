// design: tokens-only
/**
 * The animated waveform of {@link VoicePromptBubble}: a fixed number of bars whose resting shape
 * comes from the voice url, looping while the clip plays and settling at half height when it stops.
 */
import { useCallback, useEffect, useRef } from 'react';
import { Animated } from 'react-native';

export const WAVEFORM_BARS = 20;

/** Deterministic "waveform" pattern from the url's characters: one height (0.3..0.99) per bar. */
export function waveformBarHeights(voiceUrl: string, bars: number = WAVEFORM_BARS): number[] {
  return Array.from({ length: bars }, (_, i) => {
    const seed = voiceUrl.codePointAt(i % voiceUrl.length) || 50;
    return 0.3 + (seed % 70) / 100;
  });
}

/** Returns one animated value per bar; only a change of `isPlaying` moves them. */
export function useVoiceWaveform(voiceUrl: string, isPlaying: boolean, reduceMotion: boolean): Animated.Value[] {
  const mountedRef = useRef(true);
  const wasPlaying = useRef(false);
  const animatedBars = useRef(
    Array.from({ length: WAVEFORM_BARS }, () => new Animated.Value(0.3)),
  ).current;

  // Generate deterministic "waveform" pattern from URL hash
  const barHeights = useRef(waveformBarHeights(voiceUrl)).current;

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

  return animatedBars;
}
