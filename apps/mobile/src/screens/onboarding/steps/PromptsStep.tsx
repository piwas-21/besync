// design: tokens-only
/**
 * Prompts step: "What should people know about you?" Three questions from a short starter list, each
 * answered in a few words. The answers go to the server on Continue (the full catalogue and the voice
 * answers stay in the profile editor, behind "complete later").
 */

import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Prompt } from '../../../api/prompts';
import { promptsApi } from '../../../api/prompts';
import { useTheme, useToast } from '../../../design';
import { t } from '../../../i18n';
import { PROMPT_SLOTS, isPromptAnswered, isStepComplete } from '../../../features/onboarding/model';
import { savePrompts } from '../../../features/onboarding/syncProfile';
import { buildStarterPrompts } from '../../../features/onboarding/starterPrompts';
import { PromptSlot } from './PromptSlot';
import { StepActions, StepLayout } from './StepLayout';
import type { StepProps } from './types';

export const PromptsStep: React.FC<StepProps> = ({ draft, patch, onNext }) => {
  const { space } = useTheme();
  const toast = useToast();
  const [starters, setStarters] = useState<Prompt[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [active, setActive] = useState(() => {
    const open = draft.prompts.findIndex((p) => !isPromptAnswered(p));
    return open === -1 ? 0 : open;
  });

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const catalogue = await promptsApi.getAllPrompts();
      setStarters(buildStarterPrompts(catalogue.categories));
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const setSlot = (index: number, next: (typeof draft.prompts)[number]) =>
    patch({ prompts: draft.prompts.map((p, i) => (i === index ? next : p)) });

  const usedElsewhere = (index: number): Set<string> =>
    new Set(draft.prompts.flatMap((p, i) => (i !== index && p ? [p.promptId] : [])));

  const choicesFor = (index: number) => (starters ?? []).filter((p) => !usedElsewhere(index).has(p.id));

  const handleContinue = async () => {
    setSaving(true);
    try {
      await savePrompts(draft);
      onNext();
    } catch {
      toast.show({ message: t('onboarding.prompts.saveFailed'), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const loadState = starters === null ? 'loading' : 'ready';
  const catalogueState = failed ? 'failed' : loadState;

  return (
    <StepLayout
      icon="edit"
      title={t('onboarding.prompts.title')}
      hint={t('onboarding.prompts.hint')}
      actions={
        <StepActions
          onContinue={() => void handleContinue()}
          continueDisabled={!isStepComplete('prompts', draft)}
          loading={saving}
        />
      }
    >
      <View style={{ gap: space.sm }}>
        {Array.from({ length: PROMPT_SLOTS }, (_, index) => {
          const prompt = draft.prompts[index] ?? null;
          return (
            <PromptSlot
              key={index}
              index={index}
              prompt={prompt}
              active={active === index}
              choices={choicesFor(index)}
              catalogueState={catalogueState}
              onOpen={() => setActive(index)}
              onPick={(choice) => setSlot(index, { promptId: choice.id, text: choice.text, answer: '' })}
              onChangeQuestion={() => setSlot(index, null)}
              onAnswer={(answer) => prompt && setSlot(index, { ...prompt, answer })}
              onRetry={() => void load()}
            />
          );
        })}
      </View>
    </StepLayout>
  );
};
