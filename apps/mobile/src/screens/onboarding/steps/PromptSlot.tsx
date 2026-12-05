// design: tokens-only
/**
 * One of the three prompt slots of onboarding. Collapsed it is a card with the question and a snippet
 * of the answer; the active one opens to a starter list (no question yet) or the answer field.
 */

import React from 'react';
import { View } from 'react-native';
import type { Prompt } from '../../../api/prompts';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { PROMPT_SLOTS, isPromptAnswered, type PromptDraft } from '../../../features/onboarding/model';
import { ActivePromptBody } from './PromptSlotParts';

interface Props {
  index: number;
  prompt: PromptDraft | null;
  active: boolean;
  /** Starter questions this slot may still pick (the other slots' questions are left out). */
  choices: readonly Prompt[];
  catalogueState: 'loading' | 'ready' | 'failed';
  onOpen: () => void;
  onPick: (prompt: Prompt) => void;
  onChangeQuestion: () => void;
  onAnswer: (answer: string) => void;
  onRetry: () => void;
}

export function PromptSlot({
  index,
  prompt,
  active,
  choices,
  catalogueState,
  onOpen,
  onPick,
  onChangeQuestion,
  onAnswer,
  onRetry,
}: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const n = index + 1;
  const answered = isPromptAnswered(prompt);
  const slotLabel = t('onboarding.prompts.slot', { n, total: PROMPT_SLOTS });
  const frame = {
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: active ? colors.primary : colors.border,
    backgroundColor: colors.surface,
    padding: space.md,
  };

  if (!active) {
    return (
      <PressableScale
        testID={`prompt-slot-${index}`}
        accessibilityRole="button"
        accessibilityLabel={t('onboarding.prompts.edit', { n })}
        haptic="selection"
        onPress={onOpen}
        style={[
          frame,
          { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64 },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text variant="caption" color="textSecondary">
            {slotLabel}
          </Text>
          <Text variant="headline" numberOfLines={2}>
            {prompt ? prompt.text : t('onboarding.prompts.pick')}
          </Text>
          <Text variant="callout" color="textSecondary" numberOfLines={1}>
            {answered ? prompt.answer : t('onboarding.prompts.empty')}
          </Text>
        </View>
        <Icon
          name={answered ? 'checkCircle' : 'chevronRight'}
          size={24}
          color={answered ? 'primary' : 'textMuted'}
        />
      </PressableScale>
    );
  }

  return (
    <View testID={`prompt-slot-${index}`} style={[frame, { gap: space.sm }]}>
      <Text variant="caption" color="textSecondary">
        {slotLabel}
      </Text>
      <ActivePromptBody
        prompt={prompt}
        choices={choices}
        catalogueState={catalogueState}
        onPick={onPick}
        onChangeQuestion={onChangeQuestion}
        onAnswer={onAnswer}
        onRetry={onRetry}
      />
    </View>
  );
}
