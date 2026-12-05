import React from 'react';
import { View } from 'react-native';
import { Card, Text, useTheme } from '../../design';

interface Props {
  title: string;
  testID?: string;
  children: React.ReactNode;
}

/** A card with a heading; the building block of the Help & safety screen. */
export function HelpSection({ title, testID, children }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <Card padding="md" testID={testID} style={{ marginBottom: space.md }}>
      <Text variant="title2" accessibilityRole="header" style={{ marginBottom: space.xs }}>
        {title}
      </Text>
      <View style={{ gap: space.xs }}>{children}</View>
    </Card>
  );
}

/** One paragraph of body text inside a section. */
export function HelpLine({ children }: Readonly<{ children: string }>) {
  return <Text variant="body">{children}</Text>;
}
