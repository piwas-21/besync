import React from 'react';
import { View } from 'react-native';
import { Card, Text, useTheme } from '../../../design';

interface Props {
  title: string;
  /** The rows (FieldRow); a hairline is drawn between neighbours. */
  children: React.ReactNode;
}

/** A section title above an inset card whose rows are divided by hairlines. */
export function SettingsGroup({ title, children }: Props) {
  const { colors, space } = useTheme();
  const rows = React.Children.toArray(children);
  return (
    <View style={{ marginTop: space.xl }}>
      <Text variant="label" color="textSecondary" accessibilityRole="header" style={{ marginBottom: space.xs, marginLeft: space.xs }}>
        {title}
      </Text>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {rows.map((row, index) => (
          <View key={index}>
            {index > 0 ? <View style={{ height: 1, backgroundColor: colors.border, marginLeft: space.md }} /> : null}
            {row}
          </View>
        ))}
      </Card>
    </View>
  );
}
