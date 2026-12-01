// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Button, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { SafetyRow } from './SafetyRow';

interface Props {
  name: string;
  /** Present only in Discover: Hide runs the deck's own pass (with its Undo). */
  onHide?: () => void;
  onReport: () => void;
  onBlock: () => void;
  onOpenSafetyTips?: () => void;
}

/** The first step: what happens with each choice, and that the other person is never told. */
export function SafetyMenuStep({ name, onHide, onReport, onBlock, onOpenSafetyTips }: Props) {
  const { space } = useTheme();
  const hint = t('safety.row.hint');
  return (
    <View testID="safety-menu">
      <Text variant="callout" color="textSecondary" style={{ marginBottom: space.xs }}>
        {t('safety.menu.notTold', { name })}
      </Text>
      {onHide ? (
        <SafetyRow
          icon="hidden"
          label={t('safety.menu.hide', { name })}
          body={t('safety.menu.hideBody')}
          hint={hint}
          testID="safety-row-hide"
          onPress={onHide}
        />
      ) : null}
      <SafetyRow
        icon="flag"
        label={t('safety.menu.report', { name })}
        body={t('safety.menu.reportBody')}
        hint={hint}
        testID="safety-row-report"
        onPress={onReport}
      />
      <SafetyRow
        icon="blockUser"
        tone="danger"
        label={t('safety.menu.block', { name })}
        body={t('safety.menu.blockBody')}
        hint={hint}
        testID="safety-row-block"
        onPress={onBlock}
      />
      {onOpenSafetyTips ? (
        <View style={{ alignItems: 'center', marginTop: space.xs }}>
          <Button label={t('safety.menu.tips')} variant="quiet" size="sm" onPress={onOpenSafetyTips} />
        </View>
      ) : null}
    </View>
  );
}
