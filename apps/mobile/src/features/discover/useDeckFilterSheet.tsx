import React, { useCallback, useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { EditorAnchor } from '../editProfile/editor/anchors';
import { DiscoverFilterSheet } from './filters/DiscoverFilterSheet';
import { activeFilterCount, draftToOverrides, mergeFilters } from './filters/model';
import { dropPrefs, pausedPrefs } from './filters/premiumAccess';
import type { FilterDraft, PrefKey } from './filters/types';
import type { useDiscoverFilters } from './filters/useDiscoverFilters';

type Filters = ReturnType<typeof useDiscoverFilters>;
type FeedFilters = Parameters<typeof mergeFilters>[1];

/** The filter sheet's state and callbacks, and the sheet element the deck renders. */
export function useDeckFilterSheet(filters: Filters, feedFilters: FeedFilters) {
  const navigation = useNavigation<any>();
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The filters in effect: the server's answer over the person's own overrides.
  // Without Premium the Premium values stay saved but are not in effect: the view reads what is sent.
  const filterView = useMemo(() => mergeFilters(filters.feedParams, feedFilters), [filters.feedParams, feedFilters]);
  const pausedKeys = useMemo(() => pausedPrefs(filters.overrides, filters.access), [filters.overrides, filters.access]);
  const filterCount = activeFilterCount(filterView);
  const { apply: applyFilters, reset: resetFilters } = filters;
  const onApplyFilters = useCallback(
    (draft: FilterDraft, cleared: readonly PrefKey[]) => {
      setFiltersOpen(false);
      // Paused Premium values stay saved unless the person removed them (then the server is told to clear them).
      const keep = pausedKeys.filter((key) => !cleared.includes(key));
      applyFilters(dropPrefs(draftToOverrides(filters.overrides, filterView, draft, keep), cleared), cleared);
    },
    [applyFilters, filters.overrides, filterView, pausedKeys],
  );
  const onResetFilters = useCallback(() => {
    setFiltersOpen(false);
    resetFilters();
  }, [resetFilters]);
  // "Add yours first": the filter sheet closes and the profile editor opens at that field (T-204 link).
  const onAddFilterField = useCallback(
    (anchor: EditorAnchor | undefined) => {
      setFiltersOpen(false);
      navigation.navigate('EditProfile', { mode: 'edit', ...(anchor ? { focus: anchor } : {}) });
    },
    [navigation],
  );
  // "See Premium": the filter sheet closes first, then the Premium screen opens.
  const onOpenPremiumFromFilters = useCallback(() => {
    setFiltersOpen(false);
    navigation.navigate('Premium');
  }, [navigation]);
  const { refreshAccess } = filters;
  // Who has Premium is asked again each time the sheet opens (a purchase or a lapse changes it).
  const openFilters = useCallback(() => {
    refreshAccess();
    setFiltersOpen(true);
  }, [refreshAccess]);
  const filterSheet = !filtersOpen ? null : (
    <DiscoverFilterSheet
      visible={filtersOpen}
      view={filterView}
      overrides={filters.overrides}
      canReset={Object.keys(filters.overrides).length > 0}
      movedNotice={filters.movedNotice}
      onNoticeShown={filters.acknowledgeMoved}
      onAddField={onAddFilterField}
      onClose={() => setFiltersOpen(false)}
      onApply={onApplyFilters}
      onReset={onResetFilters}
      access={filters.access}
      pausedKeys={pausedKeys}
      onOpenPremium={onOpenPremiumFromFilters}
    />
  );
  return { filtersOpen, filterCount, openFilters, filterSheet };
}
