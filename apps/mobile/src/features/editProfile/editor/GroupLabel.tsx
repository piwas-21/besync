import React from 'react';
import { View } from 'react-native';
import { Text, useTheme } from '../../../design';
import { ROW_PADDING } from './FieldRow';

interface Props {
  title: string;
  testID?: string;
}

/** A small sub-header inside a settings card that groups the rows under it (for example "Kids"). */
export function GroupLabel({ title, testID }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <View
      testID={testID}
      style={{ paddingHorizontal: ROW_PADDING, paddingTop: space.sm, paddingBottom: space.xxs }}
    >
      <Text variant="label" color="textSecondary" accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}
