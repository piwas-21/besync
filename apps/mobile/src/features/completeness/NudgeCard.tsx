import React, { useCallback } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { CompletenessData } from '../../api/profile';
import { Button, Card, Text, screenGutter, useTheme } from '../../design';
import { t } from '../../i18n';
import { NUDGE_COPY, editTargetFor, pickNudgeItem } from './model';
import type { NudgeDismissals } from './useNudgeDismissals';

interface Props extends NudgeDismissals {
  completeness: CompletenessData | null;
  /** One slim banner (under the Discover header) instead of a card between content. */
  compact?: boolean;
}

/**
 * The one in-feed nudge: the first missing key field, with "Add" and "Not now". Renders nothing
 * without completeness data, without a missing key field, or while the item is dismissed. The
 * dismissals come from the owner (read once per deck, see `useNudgeDismissals`).
 */
export function CompletenessNudge({ completeness, dismissals, dismiss, compact = false }: Props) {
  const navigation = useNavigation<any>();
  const { colors, space } = useTheme();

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

  if (compact) {
    return (
      <View
        testID="completeness-nudge"
        style={{ paddingHorizontal: screenGutter, paddingBottom: space.xs, backgroundColor: colors.bg }}
      >
        <Card padding="md" style={{ paddingVertical: space.sm }}>
          <Text variant="callout">{t(copy)}</Text>
          <View style={{ flexDirection: 'row', gap: space.xs, marginTop: space.xs }}>
            <Button label={t('completeness.nudge.add')} size="sm" onPress={add} />
            <Button label={t('completeness.nudge.notNow')} size="sm" variant="quiet" onPress={notNow} />
          </View>
        </Card>
      </View>
    );
  }

  return (
    <View testID="completeness-nudge" style={{ marginBottom: space.lg }}>
      <Card padding="md">
        <Text variant="body" style={{ marginBottom: space.md }}>
          {t(copy)}
        </Text>
        <View style={{ flexDirection: 'row', gap: space.xs }}>
          <Button label={t('completeness.nudge.add')} size="sm" onPress={add} />
          <Button label={t('completeness.nudge.notNow')} size="sm" variant="quiet" onPress={notNow} />
        </View>
      </Card>
    </View>
  );
}
