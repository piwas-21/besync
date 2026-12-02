// design: tokens-only
import React from 'react';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { minTouchTarget } from '../../../design/tokens/layout';
import { t } from '../../../i18n';

/** "‹ Back" at the top of every step after the first (the sheet header only holds the title and Close). */
export function BackRow({ onPress }: Readonly<{ onPress: () => void }>) {
  const { space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={t('safety.back')}
      testID="safety-back"
      onPress={onPress}
      hitSlop={space.xs}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: space.xxs,
        minHeight: minTouchTarget,
        marginBottom: space.xxs,
      }}
    >
      <Icon name="chevronLeft" size={20} color="primary" />
      <Text variant="label" color="primary">
        {t('safety.back')}
      </Text>
    </PressableScale>
  );
}
