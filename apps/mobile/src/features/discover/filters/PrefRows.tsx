import React from 'react';
import type { FilterAccess } from '../../../api/discover';
import type { EditorAnchor } from '../../editProfile/editor/anchors';
import type { ProfileOptions } from '../../profileDetails/types';
import { EDITOR_ANCHOR, prefSummary } from './filterFields';
import { FilterRow } from './FilterRow';
import { clearPref } from './model';
import { isGated } from './premiumAccess';
import type { PremiumState } from './rowState';
import type { FilterDraft, PrefKey } from './types';

interface Props {
  keys: readonly PrefKey[];
  draft: FilterDraft;
  setDraft: (update: (previous: FilterDraft) => FilterDraft) => void;
  options: ProfileOptions;
  access: FilterAccess;
  /** Premium preferences with a saved value, paused: the person has no Premium now. */
  paused: readonly PrefKey[];
  /** Why a row is closed: the person has no answer of their own, or hides it from other people. */
  lockFor: (key: PrefKey) => 'add' | 'show' | null;
  onOpen: (key: PrefKey) => void;
  onOpenPremium: (key: PrefKey) => void;
  onClearPaused: (key: PrefKey) => void;
  onAddField: (anchor: EditorAnchor | undefined) => void;
}

/** A list of preference rows: free ones open their sheet, Premium ones without Premium lock or pause. */
export function PrefRows({
  keys,
  draft,
  setDraft,
  options,
  access,
  paused,
  lockFor,
  onOpen,
  onOpenPremium,
  onClearPaused,
  onAddField,
}: Readonly<Props>) {
  /** Not Premium-gated: no state. Gated: a saved value is paused, otherwise the row is locked. */
  const premiumStateOf = (key: PrefKey, gated: boolean): PremiumState | null => {
    if (!gated) return null;
    return paused.includes(key) ? 'paused' : 'locked';
  };
  return (
    <>
      {keys.map((key) => {
        const gated = isGated(access, key);
        const premium = premiumStateOf(key, gated);
        return (
          <FilterRow
            key={key}
            prefKey={key}
            summary={prefSummary(key, draft, options)}
            dealbreaker={draft.dealbreakers.includes(key)}
            lock={lockFor(key)}
            premium={premium}
            onOpen={() => onOpen(key)}
            onOpenPremium={() => onOpenPremium(key)}
            onClear={() => (gated ? onClearPaused(key) : setDraft((p) => clearPref(p, key)))}
            onAddYours={() => onAddField(EDITOR_ANCHOR[key])}
          />
        );
      })}
    </>
  );
}
