import React from 'react';
import { View } from 'react-native';
import { getCoachMessage } from '../coach/messages';
import { getLocale } from '../../i18n';
import type { KindnessReason } from '../coach/types';
import { Button, Text, useTheme } from '../../design';

interface Props {
  reason: KindnessReason;
  onSendAnyway: () => void;
  onEdit: () => void;
}

/** "Are you sure?" before a message that may hurt. Never blocks: "Send anyway" sends it. */
export function KindnessNudge({ reason, onSendAnyway, onEdit }: Props) {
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
        <Button label="Edit message" size="sm" variant="secondary" onPress={onEdit} />
        <Button label="Send anyway" size="sm" variant="quiet" onPress={onSendAnyway} />
      </View>
    </View>
  );
}
