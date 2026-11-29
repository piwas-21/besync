// design: tokens-only
/**
 * Completion Step: "Welcome to BeSync". Calm and on-brand: no confetti, a gentle fade and scale
 * (nothing moves under Reduce Motion).
 */

import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { StepProps } from './types';
import { StepActions } from './StepLayout';
import { Card, Icon, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';

export const CompletionStep: React.FC<StepProps> = ({ data, onComplete }) => {
  const { colors, space, radius, reduceMotion, motion } = useTheme();
  const scale = useRef(new Animated.Value(reduceMotion ? 1 : 0.9)).current;
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      scale.setValue(1);
      opacity.setValue(1);
      return undefined;
    }
    const animation = Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 7, tension: 40, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: motion.durations.slow, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, motion, scale, opacity]);

  return (
    <View style={[styles.container, { paddingHorizontal: space.lg, paddingTop: space.xl, paddingBottom: space.lg }]}>
      <Animated.View style={[styles.center, { opacity, transform: [{ scale }] }]}>
        <View
          style={{ backgroundColor: colors.primarySoft, borderRadius: radius.full, padding: space.lg, marginBottom: space.lg }}
        >
          <Icon name="heart" size={36} color="onPrimarySoft" />
        </View>
        <Text variant="display" accessibilityRole="header" style={styles.textCenter}>
          {t('onboarding.done.title')}
        </Text>
        <Text variant="title2" color="primary" style={[styles.textCenter, { marginTop: space.xs }]}>
          {t('onboarding.done.greeting', { name: data.displayName })}
        </Text>
        <Card style={{ marginTop: space.xl, alignSelf: 'stretch' }}>
          <Text variant="headline" style={styles.textCenter}>
            {t('onboarding.done.mission')}
          </Text>
          <Text variant="callout" color="textSecondary" style={[styles.textCenter, { marginTop: space.xs }]}>
            {t('onboarding.done.body')}
          </Text>
        </Card>
      </Animated.View>
      <StepActions onContinue={() => onComplete?.()} continueLabel={t('onboarding.done.cta')} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'space-between' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  textCenter: { textAlign: 'center' },
});
