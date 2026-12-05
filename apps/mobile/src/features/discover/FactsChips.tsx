import React from 'react';
import { View } from 'react-native';
import { Badge, useTheme } from '../../design';

interface Props {
  facts: readonly string[];
}

/** Short facts as quiet chips. Renders nothing when there are none. */
export function FactsChips({ facts }: Readonly<Props>) {
  const { space } = useTheme();
  if (facts.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {facts.map((fact) => (
        <View key={fact} style={{ marginRight: space.xs, marginBottom: space.xs }}>
          <Badge label={fact} />
        </View>
      ))}
    </View>
  );
}
