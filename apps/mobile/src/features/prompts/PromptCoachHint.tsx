/**
 * Prompt coach hint: one short tip under the answer field (empty, generic, short, good, long).
 * Tips only: the answer is never rewritten or returned, and the hint never blocks saving.
 * The tip follows the typing after a 400 ms pause and is read out politely.
 */

import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme, type IconName } from '../../design';
import { getLocale, t } from '../../i18n';
import { getPromptTip } from '../coach/promptCoach';
import { getCoachMessage } from '../coach/messages';
import type { PromptTipKind } from '../coach/types';

export const COACH_DEBOUNCE_MS = 400;

const ICONS: Readonly<Record<PromptTipKind, IconName>> = {
  empty: 'edit-3',
  generic: 'help-circle',
  short: 'plus-circle',
  good: 'check-circle',
  long: 'scissors',
};

interface Props {
  answer: string;
}

/** The latest value, once it has stopped changing for `delayMs`. */
function useDebounced<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

export function PromptCoachHint({ answer }: Props) {
  const { colors, space, radius } = useTheme();
  const settled = useDebounced(answer, COACH_DEBOUNCE_MS);
  const locale = getLocale();
  const tip = getPromptTip(settled, locale);
  const message = getCoachMessage(tip.messageKey, locale);
  const good = tip.kind === 'good';

  return (
    <View
      testID="prompt-coach-hint"
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={t('prompts.coach.a11y', { tip: message })}
      style={[
        styles.row,
        {
          backgroundColor: good ? colors.trustSoft : colors.surfaceMuted,
          borderRadius: radius.sm,
          padding: space.sm,
          marginTop: space.sm,
          gap: space.xs,
        },
      ]}
    >
      <Icon name={ICONS[tip.kind]} size={18} color={good ? 'onTrustSoft' : 'textSecondary'} />
      <Text variant="callout" color={good ? 'onTrustSoft' : 'textSecondary'} style={styles.text}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  text: { flex: 1 },
});
