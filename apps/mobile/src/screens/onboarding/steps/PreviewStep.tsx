// design: tokens-only
/**
 * Preview step: the person's own card, exactly as Discover shows it to others (the story component
 * without like targets, actions or report / block), with "Looks good" and "Edit my profile" before
 * Discover opens. The card loads the person's own public profile from the server.
 */

import React from 'react';
import { View } from 'react-native';
import { useAuth } from '../../../contexts/AuthContext';
import { Button, Skeleton, Text, screenGutter, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { ProfileStory } from '../../../features/discover/ProfileStory';
import type { WhyReason } from '../../../features/discover/whyYouTwo';
import { usePreviewProfile } from '../../../features/editProfile/editor/usePreviewProfile';

/** Nothing is shared with yourself, so "why you two" is empty. */
const NO_REASONS: readonly WhyReason[] = [];

export type PreviewChoice = 'discover' | 'editor';

interface Props {
  onFinish: (choice: PreviewChoice) => void;
}

export const PreviewStep: React.FC<Props> = ({ onFinish }) => {
  const { colors, space } = useTheme();
  const { user } = useAuth();
  const { story, status, retry } = usePreviewProfile(user?.id === undefined ? undefined : String(user.id), 0, true);

  const body = () => {
    if (story) return <ProfileStory profile={story} reasons={NO_REASONS} />;
    if (status === 'error') {
      return (
        <View style={{ padding: screenGutter, gap: space.sm, alignItems: 'flex-start' }}>
          <Text variant="body" color="textSecondary" accessibilityRole="alert">
            {t('onboarding.preview.loadFailed')}
          </Text>
          <Button label={t('onboarding.prompts.retry')} variant="secondary" size="sm" onPress={() => void retry()} />
        </View>
      );
    }
    return (
      <View
        accessible
        accessibilityLabel={t('onboarding.loading')}
        accessibilityLiveRegion="polite"
        style={{ padding: screenGutter, gap: space.md }}
      >
        <Skeleton height={320} />
        <Skeleton height={20} width="60%" />
        <Skeleton height={96} />
      </View>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: screenGutter, paddingTop: space.sm, paddingBottom: space.sm, gap: space.xxs }}>
        <Text variant="title2" accessibilityRole="header">
          {t('onboarding.preview.title')}
        </Text>
        <Text variant="callout" color="textSecondary">
          {t('onboarding.preview.hint')}
        </Text>
      </View>

      <View style={{ flex: 1 }}>
        {body()}
      </View>

      <View
        style={{
          paddingHorizontal: screenGutter,
          paddingTop: space.sm,
          paddingBottom: space.sm,
          gap: space.xs,
          backgroundColor: colors.bg,
        }}
      >
        <Button label={t('onboarding.preview.looksGood')} onPress={() => onFinish('discover')} />
        <Button label={t('onboarding.preview.edit')} variant="quiet" size="sm" onPress={() => onFinish('editor')} />
      </View>
    </View>
  );
};
