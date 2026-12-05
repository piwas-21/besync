// design: tokens-only
import React from 'react';
import { Icon, PressableScale, Text, useTheme } from '../../design';
import { minTouchTarget } from '../../design/tokens/layout';
import { t } from '../../i18n';

interface Props {
  name: string;
  onPress: () => void;
}

/**
 * The very end of a profile: one quiet row that opens the safety sheet. Neutral colour, no
 * underline, wraps instead of clipping.
 */
export function ProfileSafetyRow({ name, onPress }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={t('safety.profileRow', { name })}
      accessibilityHint={t('safety.profileRow.hint')}
      testID="profile-safety-row"
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xs,
        minHeight: minTouchTarget,
        marginTop: space.md,
        paddingVertical: space.xs,
        paddingHorizontal: space.md,
      }}
    >
      <Icon name="safety" size={20} color="textSecondary" />
      <Text variant="callout" color="textSecondary" style={{ flexShrink: 1, textAlign: 'center' }}>
        {t('safety.profileRow', { name })}
      </Text>
    </PressableScale>
  );
}
