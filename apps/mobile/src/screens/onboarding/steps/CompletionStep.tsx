/**
 * Completion Step — "Welcome to BeSync 🎉"
 * Celebratory, on-brand. Reinforces mission alignment.
 * Anti-dopamine: No confetti. Subtle glow/pulse animation.
 */

import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
} from 'react-native';
import { StepProps } from './types';
import { COLORS, SPACING, FONT_SIZES } from '../../../constants';

export const CompletionStep: React.FC<StepProps> = ({ data, onComplete }) => {
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(200),
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 6,
          tension: 40,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [scaleAnim, fadeAnim]);

  return (
    <View style={styles.container}>
      <View style={styles.spacer} />
      
      <Animated.View
        style={[
          styles.celebrationSection,
          {
            opacity: fadeAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <Text style={styles.celebrationEmoji}>🎉</Text>
        <Text style={styles.welcomeTitle}>Welcome to BeSync</Text>
        <Text style={styles.welcomeName}>{data.displayName}!</Text>
        
        <View style={styles.missionCard}>
          <Text style={styles.missionText}>
            Quality over quantity — always.
          </Text>
          <Text style={styles.missionSubtext}>
            You're now part of a community that values{'\n'}
            genuine connections over endless swiping.
          </Text>
        </View>
      </Animated.View>

      <View style={styles.actionSection}>
        <TouchableOpacity
          style={styles.exploreButton}
          onPress={onComplete}
          accessibilityLabel="Explore BeSync"
          accessibilityRole="button"
        >
          <Text style={styles.exploreText}>Explore BeSync</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xxl,
    paddingBottom: SPACING.lg,
  },
  spacer: {
    flex: 0.2,
  },
  celebrationSection: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  celebrationEmoji: {
    fontSize: 64,
    marginBottom: SPACING.lg,
  },
  welcomeTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  welcomeName: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '600',
    color: COLORS.primary,
    marginTop: SPACING.xs,
  },
  missionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: SPACING.lg,
    marginTop: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    width: '100%',
  },
  missionText: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '600',
    color: COLORS.primaryLight,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  missionSubtext: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: SPACING.sm,
    lineHeight: 20,
  },
  actionSection: {
    gap: SPACING.md,
  },
  exploreButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    minHeight: 56,
    justifyContent: 'center',
  },
  exploreText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.lg,
    fontWeight: '700',
  },
});
