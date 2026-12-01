// design: tokens-only
/**
 * One of the three prompt slots of onboarding. Collapsed it is a card with the question and a snippet
 * of the answer; the active one opens to a starter list (no question yet) or the answer field.
 */

import React from 'react';
import { TextInput, View } from 'react-native';
import type { Prompt } from '../../../api/prompts';
import { Button, Icon, PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import {
  MAX_ANSWER_LENGTH,
  MIN_ANSWER_LENGTH,
  PROMPT_SLOTS,
  isPromptAnswered,
  type PromptDraft,
} from '../../../features/onboarding/model';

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
}: Props) {
  const { colors, space, radius, type } = useTheme();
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
      {prompt ? (
        <>
          <Text variant="prompt">{prompt.text}</Text>
          <TextInput
            accessibilityLabel={t('onboarding.prompts.answerLabel')}
            placeholder={t('onboarding.prompts.answerPlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={prompt.answer}
            onChangeText={onAnswer}
            maxLength={MAX_ANSWER_LENGTH}
            multiline
            style={{
              minHeight: 96,
              textAlignVertical: 'top',
              borderRadius: radius.md,
              borderWidth: 1.5,
              borderColor: colors.border,
              backgroundColor: colors.bg,
              color: colors.text,
              padding: space.sm,
              fontSize: type.body.fontSize,
            }}
          />
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <Button
              label={t('onboarding.prompts.change')}
              variant="quiet"
              size="sm"
              style={{ paddingHorizontal: 0 }}
              onPress={onChangeQuestion}
            />
            <Text
              variant="caption"
              color={prompt.answer.trim().length >= MIN_ANSWER_LENGTH ? 'textSecondary' : 'danger'}
            >
              {prompt.answer.length > 0 && prompt.answer.trim().length < MIN_ANSWER_LENGTH
                ? t('onboarding.prompts.tooShort', { min: MIN_ANSWER_LENGTH })
                : `${prompt.answer.length}/${MAX_ANSWER_LENGTH}`}
            </Text>
          </View>
        </>
      ) : catalogueState === 'failed' ? (
        <View style={{ gap: space.sm, alignItems: 'flex-start' }}>
          <Text variant="body" color="textSecondary" accessibilityRole="alert">
            {t('onboarding.prompts.loadFailed')}
          </Text>
          <Button
            label={t('onboarding.prompts.retry')}
            variant="secondary"
            size="sm"
            onPress={onRetry}
          />
        </View>
      ) : catalogueState === 'loading' ? (
        <Text variant="body" color="textSecondary">
          {t('onboarding.loading')}
        </Text>
      ) : (
        <View accessibilityRole="radiogroup" style={{ gap: space.xs }}>
          <Text variant="headline">{t('onboarding.prompts.pick')}</Text>
          {choices.map((choice) => (
            <PressableScale
              key={choice.id}
              accessibilityRole="radio"
              accessibilityLabel={choice.text}
              accessibilityState={{ selected: false }}
              haptic="selection"
              onPress={() => onPick(choice)}
              style={{
                minHeight: 48,
                justifyContent: 'center',
                paddingHorizontal: space.sm,
                borderRadius: radius.md,
                backgroundColor: colors.surfaceMuted,
              }}
            >
              <Text variant="body">{choice.text}</Text>
            </PressableScale>
          ))}
        </View>
      )}
    </View>
  );
}
