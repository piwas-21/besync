import React from 'react';
import { View } from 'react-native';
import { Button, Text, useTheme } from '../../design';
import { t } from '../../i18n';

interface Props {
  name: string;
  onReport: () => void;
  onBlock: () => void;
}

/**
 * The very end of a profile: Report and Block as quiet text buttons, each with one sentence on
 * what happens. The confirm flows are the same ones the "⋯" sheet uses.
 */
export function ProfileEndActions({ name, onReport, onBlock }: Props) {
  const { space } = useTheme();
  return (
    <View testID="profile-end-actions" style={{ marginTop: space.md, alignItems: 'center' }}>
      <Button
        label={t('safety.sheet.reportLabel', { name })}
        variant="quiet"
        testID="end-report"
        onPress={onReport}
      />
      <Text variant="caption" color="textMuted" style={{ textAlign: 'center', marginBottom: space.sm }}>
        {t('safety.end.reportBody')}
      </Text>
      <Button label={t('safety.sheet.blockLabel', { name })} variant="quiet" testID="end-block" onPress={onBlock} />
      <Text variant="caption" color="textMuted" style={{ textAlign: 'center' }}>
        {t('safety.end.blockBody')}
      </Text>
    </View>
  );
}
