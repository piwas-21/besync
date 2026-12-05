import React from 'react';
import { View } from 'react-native';
import { Button, Card, useTheme } from '../../design';
import { t } from '../../i18n';
import { VoicePromptBubble } from '../../components/VoicePromptBubble';
import type { PublicProfilePrompt } from '../../api/profile';

interface Props {
  prompt: PublicProfilePrompt;
  /** Shows the Like button (a voice like). Absent on a plain profile. */
  onLike?: () => void;
}

/** A voice answer: the question, the player, and (when liking is on) a Like. */
export function StoryVoice({ prompt, onLike }: Readonly<Props>) {
  const { space } = useTheme();
  if (!prompt.voiceUrl) return null;
  return (
    <Card padding="md">
      <VoicePromptBubble
        voiceUrl={prompt.voiceUrl}
        duration={prompt.voiceDuration ?? 0}
        promptText={prompt.prompt.text}
      />
      {onLike ? (
        <View style={{ marginTop: space.xs, alignItems: 'flex-end' }}>
          <Button
            label={t('discover.story.likeShort')}
            variant="secondary"
            size="sm"
            icon="heart"
            accessibilityLabel={t('discover.story.likeVoiceA11y', { prompt: prompt.prompt.text })}
            haptic="selection"
            onPress={onLike}
          />
        </View>
      ) : null}
    </Card>
  );
}
