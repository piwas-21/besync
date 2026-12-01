import React, { useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import type { FeedFilterParams, FilterAccess } from '../../../api/discover';
import { Button, Icon, SegmentedControl, Sheet, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import type { EditorAnchor } from '../../editProfile/editor/anchors';
import { useProfileOptions } from '../../profileDetails/useProfileOptions';
import { filterName } from './filterFields';
import { Section, SwitchRow } from './FilterParts';
import { draftToOverrides } from './model';
import { PrefRows } from './PrefRows';
import { PreferenceSheet } from './PreferenceSheet';
import { PremiumFilterSheet } from './PremiumFilterSheet';
import { advancedActiveCount, advancedKeys, NO_ACCESS, toWire } from './premiumAccess';
import { AgeRange, DistanceRange } from './RangeControls';
import { PREF_KEYS, type FilterDraft, type FilterView, type PrefKey } from './types';
import { useAnsweredPrefs } from './useAnsweredPrefs';
import { useFilterCount, type CountState } from './useFilterCount';

interface Props {
  visible: boolean;
  /** The filters in effect: the sheet opens on these. */
  view: FilterView;
  /** The person's saved overrides, the base of the count query. */
  overrides: FeedFilterParams;
  /** The person has overrides of their own, so Reset has something to undo. */
  canReset: boolean;
  /** The Vault was just moved in: one quiet line says so, the first time the sheet opens (T-222). */
  movedNotice?: boolean;
  onNoticeShown?: () => void;
  onClose: () => void;
  /** `cleared` are the paused Premium filters the person removed (sent to the server as `clear`). */
  onApply: (draft: FilterDraft, cleared: readonly PrefKey[]) => void;
  onReset: () => void;
  /** "Add yours first": open the profile editor at this field (the T-204 deep link). */
  onAddField: (anchor: EditorAnchor | undefined) => void;
  /** Which filters are Premium and whether this person has Premium, as the server said (T-228). Default: none. */
  access?: FilterAccess;
  /** Premium filters with a saved value that is paused because Premium is not active. */
  pausedKeys?: readonly PrefKey[];
  /** "See Premium": the caller closes the filters and opens the Premium screen. */
  onOpenPremium?: () => void;
}

type Tab = 'basic' | 'advanced';

/** "Show 23 people", "Show 50+ people"; plain "Show people" while loading or when the count failed. */
export function applyLabel(state: CountState): string {
  if (state.status !== 'ok') return t('discover.filters.apply');
  const { count, capped, few } = state.count;
  if (few || count === null) return t('discover.filters.applyFew');
  return capped ? t('discover.filters.applyCapped', { count }) : t('discover.filters.applyCount', { count });
}

/** The line under a low count: which dealbreaker to turn off, or a plain "no one yet". */
function adviceLine(state: CountState, narrowed: boolean): string | null {
  if (state.status !== 'ok') return null;
  const { few, advice } = state.count;
  if (advice) {
    const name = filterName(advice.key as PrefKey);
    return t(advice.atLeast ? 'discover.filters.adviceMore' : 'discover.filters.advice', { name, count: advice.adds });
  }
  // With nothing narrowed there is nothing to loosen: a small pool is just a small pool.
  return few && narrowed ? t('discover.filters.noneYet') : null;
}

/**
 * The Discover filters. Basics (age, distance) always apply. Preferences are soft by default: each
 * row opens a focused sheet where it can become a dealbreaker. The sticky button shows the
 * approximate count. When the server lists Premium filters (T-228) a Basic | Advanced control splits
 * them: Advanced rows stay visible for everyone, locked with a quiet chip without Premium. With none
 * listed (or before the server answered) it is one list with no locks. It is the only home of
 * preferences and dealbreakers (the Vault screen was retired into it, T-222); a quiet line at the top
 * says they are private.
 */
export function DiscoverFilterSheet({
  visible,
  view,
  overrides,
  canReset,
  movedNotice = false,
  onNoticeShown,
  onClose,
  onApply,
  onReset,
  onAddField,
  access = NO_ACCESS,
  pausedKeys = [],
  onOpenPremium,
}: Props) {
  const { space } = useTheme();
  const options = useProfileOptions();
  const answered = useAnsweredPrefs(visible);
  const [draft, setDraft] = useState<FilterDraft>(view.draft);
  const [open, setOpen] = useState<PrefKey | null>(null);
  const [tab, setTab] = useState<Tab>('basic');
  const [premiumFor, setPremiumFor] = useState<PrefKey | null>(null);
  const [cleared, setCleared] = useState<readonly PrefKey[]>([]);
  // Kept for this opening, so the line stays while the sheet is open and is gone the next time
  const [showNotice] = useState(movedNotice);
  useEffect(() => {
    if (visible && showNotice) onNoticeShown?.();
  }, [visible, showNotice]);

  // Each opening starts from the filters in effect.
  useEffect(() => {
    if (visible) {
      setDraft(view.draft);
      setOpen(null);
      setTab('basic');
      setPremiumFor(null);
      setCleared([]);
    }
  }, [visible]);

  const advanced = useMemo(() => advancedKeys(access), [access]);
  const split = advanced.length > 0;
  const basicPrefs = split ? PREF_KEYS.filter((key) => !advanced.includes(key)) : PREF_KEYS;
  /** Paused values still shown: the ones the person has not removed in this opening. */
  const paused = pausedKeys.filter((key) => !cleared.includes(key));
  const reserved = (overrides.dealbreakers ?? []).filter((key) => paused.includes(key as PrefKey)).length;
  const advancedCount = advancedActiveCount(draft, advanced);

  // The count asks about this draft as it would be saved, without Premium values the person cannot use.
  const params = useMemo(
    () => toWire(draftToOverrides(overrides, view, draft), access),
    [overrides, view, draft, access],
  );
  const count = useFilterCount(params, visible);
  const advice = adviceLine(count, Object.keys(params).length > 0);

  /** Why a row is closed: the person has no answer of their own, or hides it from other people. */
  const lockFor = (key: PrefKey): 'add' | 'show' | null => {
    if (answered === null || answered.answered.has(key)) return null;
    return answered.hidden.has(key) ? 'show' : 'add';
  };
  const showBasic = !split || tab === 'basic';
  const rowProps = {
    draft,
    setDraft,
    options,
    access,
    paused,
    lockFor,
    onOpen: setOpen,
    onOpenPremium: setPremiumFor,
    onClearPaused: (key: PrefKey) => setCleared((previous) => [...previous, key]),
    onAddField,
  };
  const confirmReset = () =>
    Alert.alert(t('discover.filters.resetTitle'), t('discover.filters.resetMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('discover.filters.reset'), style: 'destructive', onPress: onReset },
    ]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('discover.filters.title')}
      closeLabel={t('common.close')}
      testID="discover-filter-sheet"
      headerAction={
        canReset ? (
          <Button
            label={t('discover.filters.reset')}
            accessibilityHint={t('discover.filters.resetHint')}
            testID="filter-reset"
            variant="quiet"
            size="sm"
            onPress={confirmReset}
          />
        ) : undefined
      }
      footer={
        <View>
          {advice ? (
            <Text variant="callout" color="textSecondary" testID="filter-advice" style={{ marginBottom: space.xs }}>
              {advice}
            </Text>
          ) : null}
          <Button label={applyLabel(count)} testID="filter-apply" onPress={() => onApply(draft, cleared)} />
        </View>
      }
    >
      {split ? (
        <View style={{ marginBottom: space.sm }}>
          <SegmentedControl
            testID="filter-tabs"
            accessibilityLabel={t('discover.filters.tab.a11y')}
            value={tab}
            onChange={(id) => setTab(id === 'advanced' ? 'advanced' : 'basic')}
            segments={[
              { id: 'basic', label: t('discover.filters.tab.basic'), testID: 'filter-tab-basic' },
              {
                id: 'advanced',
                label:
                  advancedCount > 0
                    ? t('discover.filters.tab.advancedCount', { count: advancedCount })
                    : t('discover.filters.tab.advanced'),
                testID: 'filter-tab-advanced',
              },
            ]}
          />
        </View>
      ) : null}

      <View
        testID="filter-privacy"
        accessible
        accessibilityLabel={t('discover.filters.privacy')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}
      >
        <Icon name="lock" size={14} color="textSecondary" />
        <Text variant="caption" color="textSecondary" style={{ flexShrink: 1 }}>
          {t('discover.filters.privacy')}
        </Text>
      </View>

      {showNotice ? (
        <View
          testID="filter-moved-notice"
          accessible
          accessibilityLabel={t('discover.filters.moved')}
          style={{ marginTop: space.sm }}
        >
          <Text variant="caption" color="textSecondary">
            {t('discover.filters.moved')}
          </Text>
        </View>
      ) : null}

      {showBasic ? (
      <Section title={t('discover.filters.section.basics')}>
        <Text variant="callout" color="textSecondary">
          {t('discover.filters.basicsHint')}
        </Text>
        <View style={{ marginTop: space.md }}>
          <Text variant="label" color="textSecondary" style={{ marginBottom: space.xxs }}>
            {t('discover.filters.name.age')}
          </Text>
          <AgeRange draft={draft} setDraft={setDraft} />
        </View>
        <View style={{ marginTop: space.md }}>
          <Text variant="label" color="textSecondary" style={{ marginBottom: space.xxs }}>
            {t('discover.filters.name.distance')}
          </Text>
          <DistanceRange draft={draft} setDraft={setDraft} unavailable={view.distanceUnavailable} />
        </View>
        <View style={{ marginTop: space.xs }}>
          <SwitchRow
            testID="filter-run-out"
            label={t('discover.filters.runOut')}
            value={draft.runOut}
            onChange={(value) => setDraft((p) => ({ ...p, runOut: value }))}
          />
          <Text variant="caption" color="textSecondary">
            {t('discover.filters.runOutHint')}
          </Text>
        </View>
      </Section>
      ) : null}

      {showBasic ? (
        <Section title={t('discover.filters.section.preferences')}>
          <Text variant="callout" color="textSecondary">
            {t('discover.filters.preferencesHint')}
          </Text>
          <View style={{ marginTop: space.xs }} testID="filter-preferences">
            <PrefRows keys={basicPrefs} {...rowProps} />
          </View>
        </Section>
      ) : (
        <Section title={t('discover.filters.section.advanced')}>
          {access.premium ? (
            <Text variant="callout" color="textSecondary">
              {t('discover.filters.preferencesHint')}
            </Text>
          ) : (
            <Text variant="callout" color="textSecondary" testID="filter-advanced-free">
              {t('discover.filters.advancedFree')}
            </Text>
          )}
          <View style={{ marginTop: space.xs }} testID="filter-advanced">
            <PrefRows keys={advanced} {...rowProps} />
          </View>
        </Section>
      )}

      <PreferenceSheet
        prefKey={open}
        draft={draft}
        setDraft={setDraft}
        options={options}
        reservedDealbreakers={reserved}
        onClose={() => setOpen(null)}
      />
      <PremiumFilterSheet
        prefKey={premiumFor}
        onClose={() => setPremiumFor(null)}
        onSeePremium={() => {
          setPremiumFor(null);
          onOpenPremium?.();
        }}
      />
    </Sheet>
  );
}
