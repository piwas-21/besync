import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../ThemeContext';
import { Button } from './Button';
import { Text } from './Text';

interface Action {
  label: string;
  onPress: () => void;
}

interface Props {
  title: string;
  body?: string;
  illustration?: React.ReactNode;
  primaryAction?: Action;
  secondaryAction?: Action;
}

export function EmptyState({ title, body, illustration, primaryAction, secondaryAction }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: space.xl }}>
      {illustration ? <View style={{ marginBottom: space.lg }}>{illustration}</View> : null}
      <Text variant="title2" style={{ textAlign: 'center' }} accessibilityRole="header">
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginTop: space.xs }}>
          {body}
        </Text>
      ) : null}
      {primaryAction ? (
        <View style={{ marginTop: space.xl, alignSelf: 'stretch' }}>
          <Button label={primaryAction.label} onPress={primaryAction.onPress} />
        </View>
      ) : null}
      {secondaryAction ? (
        <View style={{ marginTop: space.xs }}>
          <Button label={secondaryAction.label} onPress={secondaryAction.onPress} variant="quiet" size="sm" />
        </View>
      ) : null}
    </View>
  );
}
