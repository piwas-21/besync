import React from 'react';
import { View } from 'react-native';
import { EmptyState, screenGutter, useTheme } from '../../design';
import { t } from '../../i18n';
import { CoachMark } from './CoachMark';
import { UndoPassToast } from './UndoPassToast';
import { ACTION_BOTTOM, ACTION_SIZE, SIGNAL_SIZE } from './layout';
import type { useCoachTips } from './useCoachTips';

/** The Sync Signal button's top edge, measured from the bottom of the story: the tip's arrow points at it. */
const SIGNAL_TIP_OFFSET = ACTION_BOTTOM + (ACTION_SIZE + SIGNAL_SIZE) / 2 + 4;

type CoachTip = NonNullable<ReturnType<typeof useCoachTips>>;

/** The first-use tip: the likes tip points at the header's subtitle, the signal tip at the Sync Signal button. */
export function DeckCoachTip({ tip, headerHeight }: Readonly<{ tip: CoachTip; headerHeight: number }>) {
  const { space } = useTheme();
  return (
    <CoachMark
      anchor={tip.kind === 'likes' ? 'header' : 'signal'}
      text={tip.text}
      dismissLabel={t('discover.hint.dismiss')}
      onDismiss={tip.dismiss}
      offset={tip.kind === 'likes' ? Math.max(0, headerHeight - space.xs) : SIGNAL_TIP_OFFSET}
    />
  );
}

/** Nobody came back and filters narrow the deck: say so and offer the filters. */
export function FilteredEmpty({ onAdjust }: Readonly<{ onAdjust: () => void }>) {
  return (
    <View style={{ flex: 1, justifyContent: 'center' }} testID="filtered-empty">
      <EmptyState
        title={t('discover.filters.empty.title')}
        body={t('discover.filters.empty.body')}
        primaryAction={{ label: t('discover.filters.empty.adjust'), onPress: onAdjust }}
      />
    </View>
  );
}

/** The undo-pass toast floating above the action row. */
export function DeckUndoToast({
  undo,
  bottomInset,
}: Readonly<{ undo: React.ComponentProps<typeof UndoPassToast>; bottomInset: number }>) {
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: screenGutter, right: screenGutter, bottom: bottomInset + ACTION_BOTTOM }}
    >
      <UndoPassToast {...undo} />
    </View>
  );
}
