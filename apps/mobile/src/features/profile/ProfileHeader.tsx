import React from 'react';
import { View } from 'react-native';
import type { Profile } from '../../api/profile';
import { Card, Text, useTheme } from '../../design';
import { IntentionBadge } from '../../components/IntentionBadge';
import { VoicePromptBubble } from '../../components/VoicePromptBubble';
import { t, tp } from '../../i18n';
import { CompletenessRing } from '../completeness/CompletenessRing';

const AVATAR_SIZE = 96;

/** Initial, name, age, gender, what you are looking for, bio and voice prompts. */
export function ProfileHeader({ profile }: { profile: Profile }) {
  const { colors, radius, space } = useTheme();
  const voicePrompts = profile.prompts?.filter((p) => p.voiceUrl) ?? [];

  return (
    <View>
      <View style={{ alignItems: 'center', marginVertical: space.xl }}>
        <View style={{ marginBottom: space.md }}>
          <CompletenessRing size={AVATAR_SIZE} completeness={profile.completeness}>
            <View
              style={{
                width: AVATAR_SIZE,
                height: AVATAR_SIZE,
                borderRadius: radius.full,
                backgroundColor: colors.primarySoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="display" color="onPrimarySoft" importantForAccessibility="no">
                {profile.displayName?.[0]?.toUpperCase() ?? 'U'}
              </Text>
            </View>
          </CompletenessRing>
        </View>
        <Text variant="title1" accessibilityRole="header">
          {profile.displayName}
        </Text>
        {profile.age != null ? (
          <Text variant="body" color="textSecondary" style={{ marginTop: space.xxs }}>
            {tp('profile.age', profile.age)}
          </Text>
        ) : null}
        {profile.gender ? (
          <Text variant="callout" color="textMuted" style={{ marginTop: space.xxs }}>
            {profile.gender}
          </Text>
        ) : null}
        {profile.datingMode ? (
          <View style={{ marginTop: space.sm, alignItems: 'center' }}>
            <Text variant="label" color="textSecondary" style={{ marginBottom: space.xxs }}>
              {t('profile.lookingFor')}
            </Text>
            <IntentionBadge mode={profile.datingMode} size="md" />
          </View>
        ) : null}
      </View>

      {profile.bio ? (
        <Card padding="md" style={{ marginBottom: space.md }}>
          <Text variant="body">{profile.bio}</Text>
        </Card>
      ) : null}

      {voicePrompts.length > 0 ? (
        <Card padding="md" style={{ marginBottom: space.md }}>
          <Text variant="label" color="textSecondary" style={{ marginBottom: space.sm }}>
            {t('profile.voicePrompts')}
          </Text>
          {voicePrompts.map((p) => (
            <VoicePromptBubble
              key={p.id}
              voiceUrl={p.voiceUrl!}
              duration={p.voiceDuration ?? 0}
              promptText={p.prompt.text}
            />
          ))}
        </Card>
      ) : null}
    </View>
  );
}
