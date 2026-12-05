import React from 'react';
import { View } from 'react-native';
import { Button, Sheet, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import type { ProfileOptions } from '../../profileDetails/types';
import { filterQuestion, listChoices } from './filterFields';
import { ChipGroup, SwitchRow } from './FilterParts';
import { isPrefSet, toggleDealbreaker, toggleValue } from './model';
import { HeightRange } from './RangeControls';
import { MAX_DEALBREAKERS, type FilterDraft, type ListKey, type PrefKey } from './types';

interface Props {
  /** The preference being edited; null keeps the sheet closed. */
  prefKey: PrefKey | null;
  draft: FilterDraft;
  setDraft: (update: (previous: FilterDraft) => FilterDraft) => void;
  options: ProfileOptions;
  /** Paused dealbreakers (saved, not in the draft) that still count towards the three. */
  reservedDealbreakers?: number;
  onClose: () => void;
}

/** The control of one preference: chips, the height range or the verified switch. */
function PreferenceBody({
  prefKey,
  draft,
  setDraft,
  options,
}: Omit<Props, 'onClose' | 'prefKey' | 'reservedDealbreakers'> & { prefKey: PrefKey }) {
  const { space } = useTheme();
  if (prefKey === 'height') {
    return (
      <View>
        <HeightRange draft={draft} setDraft={setDraft} />
        <Text variant="callout" color="textSecondary" testID="filter-height-self-reported" style={{ marginTop: space.xs }}>
          {t('discover.filters.heightSelfReported')}
        </Text>
      </View>
    );
  }
  if (prefKey === 'verified') {
    return (
      <View>
        <SwitchRow
          testID="filter-verified"
          label={t('discover.filters.verified')}
          value={draft.verifiedOnly}
          onChange={(value) => setDraft((p) => ({ ...p, verifiedOnly: value }))}
        />
        <Text variant="callout" color="textSecondary" testID="filter-verified-explain" style={{ marginTop: space.xs }}>
          {t('discover.filters.verifiedExplain')}
        </Text>
      </View>
    );
  }
  const group = prefKey as ListKey;
  const choices = listChoices(group, options);
  return (
    <ChipGroup
      group={group}
      values={choices.values}
      selected={draft[group]}
      label={choices.label}
      onToggle={(value) => setDraft((p) => ({ ...p, [group]: toggleValue(p[group], value) }))}
    />
  );
}

/**
 * The focused sheet of one preference: its question as the heading, the choices, and a Dealbreaker
 * switch with one line that says what it does. Changes apply to the draft at once.
 */
export function PreferenceSheet({ prefKey, draft, setDraft, options, reservedDealbreakers = 0, onClose }: Readonly<Props>) {
  const { space } = useTheme();
  const set = prefKey ? isPrefSet(draft, prefKey) : false;
  const on = prefKey ? draft.dealbreakers.includes(prefKey) : false;
  const full = !on && draft.dealbreakers.length + reservedDealbreakers >= MAX_DEALBREAKERS;

  return (
    <Sheet
      visible={prefKey !== null}
      onClose={onClose}
      title={prefKey ? filterQuestion(prefKey) : ''}
      closeLabel={t('common.close')}
      testID="filter-preference-sheet"
      footer={<Button label={t('discover.filters.done')} testID="filter-preference-done" onPress={onClose} />}
    >
      {prefKey ? (
        <View>
          <PreferenceBody prefKey={prefKey} draft={draft} setDraft={setDraft} options={options} />
          <View style={{ marginTop: space.lg }}>
            <SwitchRow
              testID="filter-dealbreaker"
              label={t('discover.filters.dealbreaker')}
              value={on}
              disabled={!set || full}
              onChange={() => setDraft((p) => toggleDealbreaker(p, prefKey, reservedDealbreakers))}
            />
            <Text variant="callout" color="textSecondary" testID="filter-dealbreaker-explain">
              {t('discover.filters.dealbreakerExplain')}
            </Text>
            {on ? (
              <Text variant="callout" color="textSecondary" testID="filter-dealbreaker-empty" style={{ marginTop: space.xs }}>
                {t('discover.filters.dealbreakerEmpty')}
              </Text>
            ) : null}
            {!set ? (
              <Text variant="caption" color="textSecondary" testID="filter-dealbreaker-pick" style={{ marginTop: space.xs }}>
                {t('discover.filters.dealbreakerPick')}
              </Text>
            ) : null}
            {full ? (
              <Text variant="caption" color="textSecondary" testID="filter-dealbreaker-full" style={{ marginTop: space.xs }}>
                {t('discover.filters.dealbreakerFull', { max: MAX_DEALBREAKERS })}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}
