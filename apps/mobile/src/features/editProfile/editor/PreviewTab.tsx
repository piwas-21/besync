import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Button, Skeleton, Text, screenGutter, useTheme, useToast } from '../../../design';
import { t } from '../../../i18n';
import { ProfileStory } from '../../discover/ProfileStory';
import type { StoryProfile } from '../../discover/storyModel';
import type { WhyReason } from '../../discover/whyYouTwo';
import type { PreviewStatus } from './usePreviewProfile';

/** Nothing is shared with yourself, so "why you two" is empty. */
const NO_REASONS: readonly WhyReason[] = [];

interface Props {
  story: StoryProfile | null;
  status: PreviewStatus;
  onRetry: () => void;
}

/** The person's own profile as others see it: the story, without like targets, actions or report/block. */
export function PreviewTab({ story, status, onRetry }: Props) {
  const { space } = useTheme();
  const toast = useToast();
  const hasStory = story !== null;
  // A refresh that failed keeps what is on screen and says so.
  useEffect(() => {
    if (status === 'error' && hasStory) toast.show({ message: t('editProfile.preview.failed'), tone: 'error' });
  }, [status, hasStory, toast]);

  return (
    <View style={{ flex: 1 }}>
      <Text variant="callout" color="textSecondary" style={{ textAlign: 'center', paddingVertical: space.sm }}>
        {t('editProfile.preview.caption')}
      </Text>
      {status === 'error' && !story ? (
        <View style={{ padding: screenGutter, gap: space.sm, alignItems: 'flex-start' }}>
          <Text variant="body" color="textSecondary" accessibilityRole="alert">
            {t('editProfile.preview.failed')}
          </Text>
          <Button label={t('editProfile.tryAgain')} variant="secondary" size="sm" onPress={onRetry} />
        </View>
      ) : story ? (
        <ProfileStory profile={story} reasons={NO_REASONS} insetTop={0} />
      ) : (
        <View
          accessible
          accessibilityLabel={t('editProfile.preview.loading')}
          accessibilityLiveRegion="polite"
          style={{ padding: screenGutter, gap: space.md }}
        >
          <Skeleton height={320} />
          <Skeleton height={20} width="60%" />
          <Skeleton height={96} />
        </View>
      )}
    </View>
  );
}
