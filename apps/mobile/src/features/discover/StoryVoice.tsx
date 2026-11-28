import React from 'react';
import { View } from 'react-native';
import { Button, Card, useTheme } from '../../design';
import { VoicePromptBubble } from '../../components/VoicePromptBubble';
import type { PublicProfilePrompt } from '../../api/profile';

interface Props {
  prompt: PublicProfilePrompt;
  /** Shows the Reply button (a voice like). Absent on a plain profile. */
  onReply?: () => void;
}

/** A voice answer: the question, the player, and (when liking is on) a Reply. */
export function StoryVoice({ prompt, onReply }: Props) {
  const { space } = useTheme();
  if (!prompt.voiceUrl) return null;
  return (
    <Card padding="md">
      <VoicePromptBubble
        voiceUrl={prompt.voiceUrl}
        duration={prompt.voiceDuration ?? 0}
        promptText={prompt.prompt.text}
      />
      {onReply ? (
        <View style={{ marginTop: space.xs, alignItems: 'flex-end' }}>
          <Button
            label="Reply"
            variant="quiet"
            size="sm"
            icon="message-circle"
            accessibilityLabel={`Reply to voice answer: ${prompt.prompt.text}`}
            onPress={onReply}
          />
        </View>
      ) : null}
    </Card>
  );
}
