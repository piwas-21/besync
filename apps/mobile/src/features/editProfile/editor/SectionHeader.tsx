import React from 'react';
import { Text, useTheme } from '../../../design';

interface Props {
  title: string;
  testID?: string;
}

/**
 * The one header style of the editor: every section title sits on the card edge (the 20 pt gutter),
 * in the headline style, 8 pt above its card. The 24 pt above it belongs to the section wrapper.
 */
export function SectionHeader({ title, testID }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <Text variant="headline" accessibilityRole="header" testID={testID} style={{ marginBottom: space.xs }}>
      {title}
    </Text>
  );
}
