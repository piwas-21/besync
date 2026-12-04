// design: tokens-only
/**
 * The inside of the open prompt slot (PromptSlot): the answer field of the chosen question, or,
 * before a question is chosen, the starter list (or its loading and failed states).
 */

import React from 'react';
import { TextInput, View } from 'react-native';
import type { Prompt } from '../../../api/prompts';
import { Button, PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { MAX_ANSWER_LENGTH, MIN_ANSWER_LENGTH, type PromptDraft } from '../../../features/onboarding/model';

type CatalogueState = 'loading' | 'ready' | 'failed';

interface BodyProps {
  prompt: PromptDraft | null;
  choices: readonly Prompt[];
  catalogueState: CatalogueState;
  onPick: (prompt: Prompt) => void;
  onChangeQuestion: () => void;
  onAnswer: (answer: string) => void;
  onRetry: () => void;
}

/** The open slot under its "Question n of 3" label. */
export function ActivePromptBody({
  prompt,
  choices,
  catalogueState,
  onPick,
  onChangeQuestion,
  onAnswer,
  onRetry,
}: Readonly<BodyProps>) {
  if (prompt) return <PromptAnswerEditor prompt={prompt} onAnswer={onAnswer} onChangeQuestion={onChangeQuestion} />;
  if (catalogueState === 'failed') return <CatalogueFailed onRetry={onRetry} />;
  if (catalogueState === 'loading') {
    return (
      <Text variant="body" color="textSecondary">
        {t('onboarding.loading')}
      </Text>
    );
  }
  return <StarterList choices={choices} onPick={onPick} />;
}

/** Under the minimum (once something is typed) a hint, otherwise the length counter. */
function AnswerCounter({ answer }: Readonly<{ answer: string }>) {
  const longEnough = answer.trim().length >= MIN_ANSWER_LENGTH;
  return (
    <Text variant="caption" color={longEnough ? 'textSecondary' : 'danger'}>
      {answer.length > 0 && !longEnough
        ? t('onboarding.prompts.tooShort', { min: MIN_ANSWER_LENGTH })
        : `${answer.length}/${MAX_ANSWER_LENGTH}`}
    </Text>
  );
}

function PromptAnswerEditor({
  prompt,
  onAnswer,
  onChangeQuestion,
}: Readonly<{ prompt: PromptDraft; onAnswer: (answer: string) => void; onChangeQuestion: () => void }>) {
  const { colors, space, radius, type } = useTheme();
  return (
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
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Button
          label={t('onboarding.prompts.change')}
          variant="quiet"
          size="sm"
          style={{ paddingHorizontal: 0 }}
          onPress={onChangeQuestion}
        />
        <AnswerCounter answer={prompt.answer} />
      </View>
    </>
  );
}

function CatalogueFailed({ onRetry }: Readonly<{ onRetry: () => void }>) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space.sm, alignItems: 'flex-start' }}>
      <Text variant="body" color="textSecondary" accessibilityRole="alert">
        {t('onboarding.prompts.loadFailed')}
      </Text>
      <Button label={t('onboarding.prompts.retry')} variant="secondary" size="sm" onPress={onRetry} />
    </View>
  );
}

function StarterList({ choices, onPick }: Readonly<{ choices: readonly Prompt[]; onPick: (prompt: Prompt) => void }>) {
  const { colors, space, radius } = useTheme();
  return (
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
  );
}
