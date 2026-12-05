// design: tokens-only
/**
 * PromptCard Component
 *
 * Displays a single prompt answer on a profile: the question small, the answer large in the
 * display face. Used on the profile story (others') and the own profile.
 */

import React from 'react';
import { View } from 'react-native';
import { Card, PressableScale, Text, useTheme } from '../design';
import type { ProfilePrompt } from '../api/prompts';

interface PromptCardProps {
  promptAnswer: ProfilePrompt;
  onPress?: () => void;
  showCategory?: boolean;
  /** Extra content inside the card, under the answer (the story puts its Reply button here). */
  footer?: React.ReactNode;
}

export const PromptCard: React.FC<PromptCardProps> = ({
  promptAnswer,
  onPress,
  showCategory = true,
  footer,
}) => {
  const { space } = useTheme();
  const category = promptAnswer.prompt.category;

  const content = (
    <Card padding="md">
      <Text variant="label" color="textSecondary">
        {promptAnswer.prompt.text}
      </Text>
      <Text variant="prompt" style={{ marginTop: space.xs }}>
        {promptAnswer.answer}
      </Text>
      {showCategory ? (
        <Text variant="caption" color="textMuted" style={{ marginTop: space.sm, textTransform: 'capitalize' }}>
          {category.replaceAll('_', ' ').toLowerCase()}
        </Text>
      ) : null}
      {footer ? <View style={{ marginTop: space.xs, alignItems: 'flex-end' }}>{footer}</View> : null}
    </Card>
  );

  if (onPress) {
    return (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${promptAnswer.prompt.text}. ${promptAnswer.answer}`}
        onPress={onPress}
      >
        {content}
      </PressableScale>
    );
  }

  return content;
};
