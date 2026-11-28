import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { Button, Card, Icon, Text, useTheme } from '../../design';

interface Props {
  visible: boolean;
  onDone: () => void;
}

const RING = 56;
const OFFSET = 22;

/**
 * The one-time Vault unlock moment: two rings move into sync and a soft pulse goes out.
 * Under Reduce Motion it is still: the rings are already together and nothing moves.
 */
export function VaultUnlock({ visible, onDone }: Props) {
  const { colors, space, reduceMotion, motion } = useTheme();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  const halo = useSharedValue(reduceMotion ? 1 : 0);
  const played = useRef(false);

  useEffect(() => {
    if (!visible || played.current) return;
    played.current = true;
    if (reduceMotion) {
      progress.value = 1;
      halo.value = 1;
      return;
    }
    progress.value = withTiming(1, { duration: motion.durations.slow * 2 });
    halo.value = withDelay(motion.durations.slow * 2, withTiming(1, { duration: motion.durations.slow * 2 }));
  }, [visible, reduceMotion, motion, progress, halo]);

  const left = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(progress.value, [0, 1], [-OFFSET, 0]) }],
  }));
  const right = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(progress.value, [0, 1], [OFFSET, 0]) }],
  }));
  const pulse = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 0 : interpolate(halo.value, [0, 0.2, 1], [0, 0.5, 0]),
    transform: [{ scale: interpolate(halo.value, [0, 1], [1, 1.8]) }],
  }));

  if (!visible) return null;

  const ring = { width: RING, height: RING, borderRadius: RING / 2, borderColor: colors.seal };

  return (
    <Card tone="vault" padding="lg" style={{ marginBottom: space.lg, alignItems: 'center' }} testID="vault-unlock">
      <View
        style={[styles.stage, { height: RING * 2 }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Animated.View style={[styles.ring, ring, styles.halo, pulse]} />
        <Animated.View style={[styles.ring, ring, left]} />
        <Animated.View style={[styles.ring, ring, right]} />
        <View style={styles.center}>
          <Icon name="unlock" size={22} color="seal" />
        </View>
      </View>
      <Text variant="title2" color="vaultText" accessibilityRole="header" style={styles.centerText}>
        Your Vault is open
      </Text>
      <Text variant="body" color="vaultMuted" style={[styles.centerText, { marginTop: space.xs }]}>
        Only you can see what is in here. We use it quietly, so people who are a clear no for you
        stay out of your day.
      </Text>
      <Button label="Got it" onPress={onDone} style={{ marginTop: space.lg, alignSelf: 'stretch' }} />
    </Card>
  );
}

const styles = StyleSheet.create({
  stage: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderWidth: 2 },
  halo: { borderWidth: 1 },
  center: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  centerText: { textAlign: 'center' },
});
