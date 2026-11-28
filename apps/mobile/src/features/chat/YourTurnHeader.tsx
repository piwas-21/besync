import React from 'react';
import { View } from 'react-native';
import { Text, useTheme } from '../../design';

interface Props {
  count: number;
  cap: number;
}

/** "Your turn · n of 6": how many people wait for you, against the server cap. */
export function YourTurnHeader({ count, cap }: Props) {
  const { space, colors, radius } = useTheme();
  const atCap = count >= cap;
  return (
    <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xs }}>
      <Text
        variant="label"
        color="textSecondary"
        accessibilityRole="header"
        accessibilityLabel={`Your turn, ${count} of ${cap} people are waiting for your answer`}
      >
        {`Your turn · ${count} of ${cap}`}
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
            {`${cap} people are waiting for you. Answer or close a chat kindly before you like someone new.`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
