import React from 'react';
import { View } from 'react-native';
import { getCoachMessage } from '../coach/messages';
import { getLocale, t } from '../../i18n';
import type { KindnessReason } from '../coach/types';
import { Button, Text, useTheme } from '../../design';

interface Props {
  reason: KindnessReason;
  onSendAnyway: () => void;
  onEdit: () => void;
}

/** "Are you sure?" before a message that may hurt. Never blocks: "Send anyway" sends it. */
export function KindnessNudge({ reason, onSendAnyway, onEdit }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  return (
    <View
      accessibilityRole="alert"
      testID="kindness-nudge"
      style={{
        backgroundColor: colors.warnSoft,
        borderRadius: radius.md,
        padding: space.sm,
        marginHorizontal: space.sm,
        marginTop: space.xs,
      }}
    >
      <Text variant="callout" color="onWarnSoft">
        {getCoachMessage(`coach.kindness.${reason}`, getLocale())}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs }}>
        <Button label={t('chat.nudge.edit')} size="sm" variant="secondary" onPress={onEdit} />
        <Button label={t('chat.nudge.sendAnyway')} size="sm" variant="quiet" onPress={onSendAnyway} />
      </View>
    </View>
  );
}
