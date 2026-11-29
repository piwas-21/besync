/**
 * Who-liked-you without a pass: one neutral line and a way to the passes. Deliberately no count
 * (the server gives none to free users), no blurred faces and no teasers.
 */

import React from 'react';
import { View } from 'react-native';
import { EmptyState, Icon, useTheme } from '../../design';
import { t } from '../../i18n';

interface Props {
  onSeePasses: () => void;
}

export function LikesLocked({ onSeePasses }: Props) {
  const { colors, radius, space } = useTheme();
  return (
    <View testID="likes-locked">
      <EmptyState
        title={t('likes.locked.title')}
        body={t('likes.locked.body')}
        illustration={
          <View style={{ backgroundColor: colors.primarySoft, borderRadius: radius.full, padding: space.lg }}>
            <Icon name="heart" size={32} color="onPrimarySoft" />
          </View>
        }
        primaryAction={{ label: t('likes.locked.cta'), onPress: onSeePasses }}
      />
    </View>
  );
}
