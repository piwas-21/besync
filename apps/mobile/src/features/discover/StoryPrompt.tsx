import React from 'react';
import { Button } from '../../design';
import { t } from '../../i18n';
import { PromptCard } from '../../components/PromptCard';
import type { PublicProfilePrompt } from '../../api/profile';
import type { ProfilePrompt } from '../../api/prompts';

interface Props {
  prompt: PublicProfilePrompt;
  /** Shows the Like button (opens the like sheet for this answer). Absent on a plain profile. */
  onLike?: () => void;
}

/** PromptCard expects the own-profile shape; fill the fields the public DTO omits. */
const toPromptCardData = (p: PublicProfilePrompt): ProfilePrompt => ({
  id: p.id,
  profileId: '',
  promptId: p.prompt.id,
  answer: p.answer,
  order: p.order,
  prompt: p.prompt as ProfilePrompt['prompt'],
  createdAt: '',
  updatedAt: '',
});

export function StoryPrompt({ prompt, onLike }: Readonly<Props>) {
  return (
    <PromptCard
      promptAnswer={toPromptCardData(prompt)}
      showCategory={false}
      footer={
        onLike ? (
          <Button
            label={t('discover.story.likeShort')}
            variant="secondary"
            size="sm"
            icon="heart"
            accessibilityLabel={t('discover.story.likeAnswerA11y', { prompt: prompt.prompt.text })}
            haptic="selection"
            onPress={onLike}
          />
        ) : undefined
      }
    />
  );
}
