// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Icon, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';

interface Props {
  name: string;
  inChat: boolean;
}

/** Calm and lasting: what happened, that a person reviews it, and where to follow it. */
export function ReportDoneStep({ name, inChat }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <View testID="safety-done" style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.sm }}>
      <Icon name="checkCircle" size={48} color="trust" weight="fill" />
      <Text variant="body" color="textSecondary" style={{ textAlign: 'center' }}>
        {t(inChat ? 'safety.done.bodyChat' : 'safety.done.body', { name })}
      </Text>
      <Text variant="callout" color="textSecondary" style={{ textAlign: 'center' }}>
        {t('safety.done.follow')}
      </Text>
    </View>
  );
}
