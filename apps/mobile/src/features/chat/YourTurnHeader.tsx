import React from 'react';
import { View } from 'react-native';
import { Text, useTheme } from '../../design';
import { t } from '../../i18n';

interface Props {
  count: number;
  cap: number;
}

/** "Your turn · n of 6": how many people wait for you, against the server cap. */
export function YourTurnHeader({ count, cap }: Readonly<Props>) {
  const { space, colors, radius } = useTheme();
  const atCap = count >= cap;
  return (
    <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xs }}>
      <Text
        variant="label"
        color="textSecondary"
        accessibilityRole="header"
        accessibilityLabel={t('chat.yourTurn.a11y', { count, cap })}
      >
        {t('chat.yourTurn.label', { count, cap })}
      </Text>
      {atCap ? (
        <View
          accessibilityRole="alert"
          style={{
            marginTop: space.xs,
            padding: space.sm,
            borderRadius: radius.md,
            backgroundColor: colors.warnSoft,
          }}
        >
          <Text variant="callout" color="onWarnSoft">
            {t('chat.yourTurn.cap', { cap })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
