import React from 'react';
import { View } from 'react-native';
import { Card, Text } from '../../design';
import { PausedNotice } from '../pause/PausedNotice';
import { BannerStack } from './BannerStack';

interface DeckBannersProps {
  top: number;
  notice: string | null;
  pausedNotice: boolean;
  onPausedDone: () => void;
}

/** The deck's transient banners: the person-is-gone notice and the paused-profile notice. */
export function DeckBanners({ top, notice, pausedNotice, onPausedDone }: Readonly<DeckBannersProps>) {
  return (
    <BannerStack top={top}>
      {notice ? (
        <View pointerEvents="none" testID="gone-notice">
          <Card padding="md" accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Text variant="callout" style={{ textAlign: 'center' }}>
              {notice}
            </Text>
          </Card>
        </View>
      ) : null}
      {pausedNotice ? <PausedNotice onDone={onPausedDone} /> : null}
    </BannerStack>
  );
}
