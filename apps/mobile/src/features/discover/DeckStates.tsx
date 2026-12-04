import React from 'react';
import { View } from 'react-native';
import { EmptyState, useTheme } from '../../design';
import { t } from '../../i18n';
import { FilteredEmpty } from './DeckParts';
import { DeckSkeleton } from './DeckSkeleton';
import { TodayDone } from './TodayDone';

/** The deck while the feed loads: the skeleton only after a short delay, so a fast load never flashes it. */
export function DeckLoading({ insetTop, showSkeleton }: Readonly<{ insetTop: number; showSkeleton: boolean }>) {
  const { colors, space } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={t('discover.deck.finding')}
      style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insetTop + space.xs }}
    >
      {/* Only after 300 ms: a fast load never flashes a skeleton. */}
      {showSkeleton ? <DeckSkeleton /> : null}
    </View>
  );
}

interface LoadErrorProps {
  /** Active filters; with any, "Adjust filters" sits beside "Try again". */
  filterCount: number;
  onRetry: () => void;
  onAdjustFilters: () => void;
  filterSheet: React.ReactNode;
}

/** The feed could not be loaded. */
export function DeckLoadError({ filterCount, onRetry, onAdjustFilters, filterSheet }: Readonly<LoadErrorProps>) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
      <EmptyState
        title={t('discover.deck.errorTitle')}
        body={t('discover.loadFailed.body')}
        primaryAction={{ label: t('discover.tryAgain'), onPress: onRetry }}
        secondaryAction={
          filterCount > 0 ? { label: t('discover.filters.empty.adjust'), onPress: onAdjustFilters } : undefined
        }
      />
      {filterSheet}
    </View>
  );
}

interface EmptyProps {
  filterCount: number;
  seen: number;
  remainingPicks: number;
  dailyLimit: number;
  onAdjustFilters: () => void;
  onOpenChats: () => void;
  onOpenPremium: () => void;
}

/**
 * Nobody left to show: "That's today's set", or, when filters left nobody at all, a way to adjust
 * them. The deck keeps its header, banners and sheets around it.
 */
export function DeckEmptyBody({
  filterCount,
  seen,
  remainingPicks,
  dailyLimit,
  onAdjustFilters,
  onOpenChats,
  onOpenPremium,
}: Readonly<EmptyProps>) {
  // Nobody came back, none seen yet and filters narrow the deck: say so, never "that's today's set".
  const filteredEmpty = filterCount > 0 && seen === 0 && remainingPicks > 0;
  if (filteredEmpty) return <FilteredEmpty onAdjust={onAdjustFilters} />;
  return (
    <TodayDone
      dailyLimit={dailyLimit}
      remainingPicks={remainingPicks}
      onOpenChats={onOpenChats}
      onOpenPremium={onOpenPremium}
    />
  );
}
