import React, { useCallback } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { CompletenessData } from '../../api/profile';
import { Card, Icon, PressableScale, Text, minTouchTarget, useTheme } from '../../design';
import { t } from '../../i18n';
import { NUDGE_COPY, editTargetFor, pickNudgeItem } from './model';
import type { NudgeDismissals } from './useNudgeDismissals';

interface Props extends NudgeDismissals {
  completeness: CompletenessData | null;
}

/**
 * The one nudge, on the Profile tab: a compact row card (icon, the first missing key field, a
 * chevron; tapping adds it) with a quiet × for "Not now". Renders nothing without completeness data, without a missing key field, or while the
 * item is dismissed. The dismissals come from the owner (see `useNudgeDismissals`).
 */
export function CompletenessNudge({ completeness, dismissals, dismiss }: Readonly<Props>) {
  const navigation = useNavigation<any>();
  const { colors, radius, space } = useTheme();

  const item = dismissals ? pickNudgeItem(completeness, dismissals, Date.now()) : null;
  const key = item?.key;

  const notNow = useCallback(() => {
    if (key) dismiss(key);
  }, [key, dismiss]);

  const add = useCallback(() => {
    if (!key) return;
    const target = editTargetFor(key);
    navigation.navigate(target.screen, target.params);
  }, [key, navigation]);

  const copy = key ? NUDGE_COPY[key] : undefined;
  if (!key || !copy) return null;

  return (
    <View testID="completeness-nudge">
      <Card padding="md" style={{ paddingVertical: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: radius.full,
              backgroundColor: colors.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="values" size={20} color="primary" weight="duotone" />
          </View>
          {/* The whole row adds the missing field, like the editor's next-step card. */}
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('completeness.nudge.add')}
            accessibilityHint={t(copy)}
            onPress={add}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: minTouchTarget }}
          >
            <Text variant="callout" style={{ flex: 1 }}>
              {t(copy)}
            </Text>
            <Icon name="chevronRight" size={16} color="textSecondary" />
          </PressableScale>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('completeness.nudge.notNow')}
            onPress={notNow}
            style={{ width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="close" size={16} color="textSecondary" />
          </PressableScale>
        </View>
      </Card>
    </View>
  );
}
