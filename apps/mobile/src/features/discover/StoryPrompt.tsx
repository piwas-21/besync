import React from 'react';
import { Button } from '../../design';
import { t } from '../../i18n';
import { PromptCard } from '../../components/PromptCard';
import type { PublicProfilePrompt } from '../../api/profile';
import type { ProfilePrompt } from '../../api/prompts';

interface Props {
  prompt: PublicProfilePrompt;
  /** Shows the Reply button (a prompt like with the note focused). Absent on a plain profile. */
  onReply?: () => void;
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

export function StoryPrompt({ prompt, onReply }: Props) {
  return (
    <PromptCard
      promptAnswer={toPromptCardData(prompt)}
      showCategory={false}
      footer={
        onReply ? (
          <Button
            label={t('discover.story.reply')}
            variant="quiet"
            size="sm"
            icon="message-circle"
            accessibilityLabel={t('discover.story.replyA11y', { prompt: prompt.prompt.text })}
            onPress={onReply}
          />
        ) : undefined
      }
    />
  );
}
