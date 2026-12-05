import React from 'react';
import { View } from 'react-native';
import { PressableScale, Text, minTouchTarget, useTheme } from '../../design';

interface LinkProps {
  label: string;
  onPress: () => void;
  /** 'end' pushes the link to the right edge (Forgot password), 'center' keeps it in the flow. */
  align?: 'center' | 'end';
}

/** A quiet text link with a 44pt touch target. */
export function AuthLink({ label, onPress, align = 'center' }: Readonly<LinkProps>) {
  const { space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={space.xxs}
      style={{
        minHeight: minTouchTarget,
        minWidth: minTouchTarget,
        justifyContent: 'center',
        alignSelf: align === 'end' ? 'flex-end' : 'center',
      }}
    >
      <Text variant="callout" color="primary" style={{ textDecorationLine: 'underline' }}>
        {label}
      </Text>
    </PressableScale>
  );
}

interface PromptProps {
  prompt: string;
  action: string;
  onPress: () => void;
}

/** "Already have an account? Sign in": a short question followed by the link that answers it. */
export function AuthSwitchPrompt({ prompt, action, onPress }: Readonly<PromptProps>) {
  const { space } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: space.xs }}>
      <Text variant="callout" color="textSecondary">
        {prompt}
      </Text>
      <AuthLink label={action} onPress={onPress} />
    </View>
  );
}
