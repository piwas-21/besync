// design: tokens-only
/**
 * The onboarding header: a back arrow and a progress bar segmented by section (About you, Photos,
 * Prompts, Basics, Verify), each segment as long as its number of questions, with the current
 * section's name under it. Segments fill as the person moves forward; going back empties them again.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, PressableScale, Text, minTouchTarget, screenGutter, useTheme } from '../../design';
import { t } from '../../i18n';
import { QUESTION_COUNT, STEPS, sectionProgress } from '../../features/onboarding/model';

interface Props {
  stepIndex: number;
  onBack?: () => void;
}

export function OnboardingProgress({ stepIndex, onBack }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const segments = sectionProgress(stepIndex);
  const section = STEPS[stepIndex]?.section ?? 'about';
  const sectionName = t(`onboarding.section.${section}`);
  const label = t('onboarding.progress.a11y', {
    section: sectionName,
    current: stepIndex + 1,
    total: QUESTION_COUNT,
  });
  // Without a back arrow (the first question) the bar and its label start at the content edge, so
  // nothing hangs off an empty slot; with the arrow they start right after it.
  const barStart = onBack ? minTouchTarget + space.xxs : screenGutter;

  return (
    <View style={{ paddingTop: space.xxs }}>
      <View
        style={[
          styles.row,
          {
            height: minTouchTarget,
            paddingLeft: onBack ? space.xxs : screenGutter,
            paddingRight: screenGutter,
          },
        ]}
      >
        {onBack ? (
          <PressableScale
            testID="onboarding-back"
            accessibilityRole="button"
            accessibilityLabel={t('onboarding.back')}
            onPress={onBack}
            style={styles.back}
          >
            <Icon name="back" size={24} color="text" />
          </PressableScale>
        ) : null}
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={label}
          accessibilityValue={{ min: 1, max: QUESTION_COUNT, now: stepIndex + 1 }}
          style={[styles.track, { gap: space.xxs }]}
        >
          {segments.map((segment) => (
            <View
              key={segment.section}
              testID={`progress-${segment.section}`}
              style={{
                flex: segment.total,
                height: 4,
                borderRadius: radius.full,
                backgroundColor: colors.border,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: `${(segment.done / segment.total) * 100}%`,
                  height: 4,
                  backgroundColor: colors.primary,
                }}
              />
            </View>
          ))}
        </View>
      </View>
      <Text
        variant="caption"
        color="textSecondary"
        style={{ marginLeft: barStart, marginTop: space.xxs }}
      >
        {sectionName}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  back: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { flex: 1, flexDirection: 'row' },
});
