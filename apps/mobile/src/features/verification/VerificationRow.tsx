import React from 'react';
import { View } from 'react-native';
import { Card, Icon, PressableScale, Text, useTheme, type IconName } from '../../design';
import { t } from '../../i18n';

interface Props {
  icon: IconName;
  label: string;
  hint: string;
  accessibilityLabel: string;
  done: boolean;
  pending: boolean;
  onPress: () => void;
}

/** One check in the verification hub: what it is and where it stands (verified / submitted / to do). */
export function VerificationRow({ icon, label, hint, accessibilityLabel, done, pending, onPress }: Readonly<Props>) {
  const { space } = useTheme();
  const openStatus = (): string => (pending ? t('verification.status.pending') : t('verification.status.todo'));
  const status = done ? t('verification.status.done') : openStatus();

  return (
    <PressableScale
      accessible
      // A verified row is information, not an action: no button role and no hint to read.
      accessibilityRole={done ? 'text' : 'button'}
      accessibilityLabel={t('verification.hub.rowA11y', { label: accessibilityLabel, status })}
      accessibilityHint={done ? undefined : hint}
      accessibilityState={done ? undefined : { disabled: false }}
      disabled={done}
      onPress={onPress}
    >
      <Card tone={done ? 'trust' : 'default'} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Icon name={icon} size={24} color={done ? 'onTrustSoft' : 'primary'} />
        <View style={{ flex: 1 }}>
          <Text variant="headline">{label}</Text>
          <Text variant="caption" color="textMuted">
            {hint}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xxs, maxWidth: 130 }}>
          {done ? <Icon name="verified" size={16} weight="fill" color="onTrustSoft" /> : null}
          <Text variant="label" color={done ? 'onTrustSoft' : 'primary'} style={{ flexShrink: 1, textAlign: 'right' }}>
            {status}
          </Text>
          {done ? null : <Icon name="chevronRight" size={16} color="primary" />}
        </View>
      </Card>
    </PressableScale>
  );
}
