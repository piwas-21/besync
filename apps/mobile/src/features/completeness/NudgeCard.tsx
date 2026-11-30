import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { CompletenessData } from '../../api/profile';
import { Button, Card, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { loadDismissals, saveDismissal } from './dismissalStore';
import { NUDGE_COPY, editTargetFor, pickNudgeItem, type Dismissals } from './model';

/**
 * The one in-feed nudge: the first missing key field, with "Add" and "Not now". Renders nothing
 * without completeness data, without a missing key field, or while the item is dismissed.
 */
export function CompletenessNudge({ completeness }: { completeness: CompletenessData | null }) {
  const navigation = useNavigation<any>();
  const { space } = useTheme();
  const [dismissals, setDismissals] = useState<Dismissals | null>(null);

  useEffect(() => {
    let active = true;
    void loadDismissals().then((loaded) => {
      if (active) setDismissals(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const item = dismissals ? pickNudgeItem(completeness, dismissals, Date.now()) : null;
  const key = item?.key;

  const notNow = useCallback(() => {
    if (!key || !dismissals) return;
    void saveDismissal(dismissals, key, Date.now()).then(setDismissals);
  }, [key, dismissals]);

  const add = useCallback(() => {
    if (!key) return;
    const target = editTargetFor(key);
    navigation.navigate(target.screen, target.params);
  }, [key, navigation]);

  const copy = key ? NUDGE_COPY[key] : undefined;
  if (!key || !copy) return null;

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
