import React from 'react';
import { View } from 'react-native';
import { t } from '../../i18n';
import { UndoPassButton } from './UndoPassButton';
import { Button, GlassSurface, Icon, PressableScale, screenGutter, useTheme } from '../../design';

interface Props {
  name: string;
  onPass: () => void;
  onLike: () => void;
  onSignal: () => void;
  /** Shown while the last pass can be taken back. */
  onUndo?: () => void;
  undoBusy?: boolean;
}

const LIKE_SIZE = 52;

/** Sticky glass bar: Not for me, a plain like, and the primary Sync Signal (name labels the like). */
export function StoryActionBar({ name, onPass, onLike, onSignal, onUndo, undoBusy }: Props) {
  const { colors, radius, space } = useTheme();
  return (
    <GlassSurface
      testID="story-action-bar"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: screenGutter,
        paddingTop: space.sm,
        paddingBottom: space.md,
        borderTopWidth: 1,
        borderTopColor: colors.border,
      }}
    >
      {onUndo ? (
        <View style={{ flexDirection: 'row', marginBottom: space.xs }}>
          <UndoPassButton accessibilityLabel={t('discover.undo.a11y')} onPress={onUndo} busy={undoBusy} />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Button
          label={t('discover.story.pass')}
          variant="secondary"
          onPress={onPass}
          style={{ paddingHorizontal: space.md }}
        />
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('discover.story.like', { name })}
          onPress={onLike}
          style={{
            width: LIKE_SIZE,
            height: LIKE_SIZE,
            marginHorizontal: space.xs,
            borderRadius: radius.full,
            borderWidth: 1.5,
            borderColor: colors.primary,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="heart" size={22} color="primary" />
        </PressableScale>
        <Button
          label={t('discover.story.signal')}
          accessibilityLabel={t('discover.story.signal')}
          haptic="commit"
          onPress={onSignal}
          style={{ flex: 1, paddingHorizontal: space.md }}
        />
      </View>
    </GlassSurface>
  );
}
