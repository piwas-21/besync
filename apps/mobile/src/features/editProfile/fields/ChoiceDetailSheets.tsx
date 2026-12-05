/** The single-choice editors of {@link DetailSheet} (an option list, the favorite interest) and the shared footer. */
import React, { useCallback, useMemo, useRef } from 'react';
import type { Profile, UpdateProfileData } from '../../../api';
import { t } from '../../../i18n';
import { interestLabel, optionLabel } from '../../profileDetails/labels';
import { PREFER_NOT_TO_SAY, type EnumField } from '../../profileDetails/types';
import { useProfileOptions } from '../../profileDetails/useProfileOptions';
import { buildFieldPatch, DETAIL_SPECS, FILTERABLE_DETAIL_FIELDS, PREFER_NOT_TO_SAY_FIELDS, type DetailField } from './detailFields';
import { ChoiceSheet } from './ChoiceSheet';
import { DealbreakerHelper } from './DealbreakerHelper';
import type { ChoiceOption } from './OptionList';
import { useSaveFeedback } from './useSaveFeedback';
import { VisibilityToggle } from './VisibilityToggle';

export interface DetailSheetProps {
  readonly field: DetailField;
  readonly visible: boolean;
  readonly profile: Profile;
  readonly save: (patch: UpdateProfileData) => Promise<void>;
  readonly saveOptimistic: (patch: UpdateProfileData) => Promise<boolean>;
  readonly onClose: () => void;
}

/**
 * The "Show on profile" switch of a details row, at the bottom of its sheet, and for a field a
 * filter can name, the quiet line about dealbreakers.
 */
export function visibilityFooter({ field, profile, saveOptimistic }: DetailSheetProps) {
  return (
    <>
      <VisibilityToggle field={field} label={t(DETAIL_SPECS[field].label)} profile={profile} saveOptimistic={saveOptimistic} />
      {FILTERABLE_DETAIL_FIELDS.includes(field) ? <DealbreakerHelper field={field} /> : null}
    </>
  );
}

/** Single choice: tapping an option saves it at once and rolls back with an error toast on failure. */
export function EnumDetailSheet(props: DetailSheetProps) {
  const { field, visible, profile, saveOptimistic, onClose } = props;
  const options = useProfileOptions();
  const feedback = useSaveFeedback();
  const choosing = useRef(false);
  const key = field as EnumField;
  const selected = profile[key] ?? null;
  const choices = useMemo<ChoiceOption[]>(() => {
    // "Prefer not to say" closes the sensitive lifestyle questions (T-219): stored, never shown to others.
    const listed = options.enums[key];
    const values = PREFER_NOT_TO_SAY_FIELDS.includes(field) && !listed.includes(PREFER_NOT_TO_SAY) ? [...listed, PREFER_NOT_TO_SAY] : listed;
    // A stored key this build does not list stays visible (humanized) and selected.
    const all = selected && !values.includes(selected) ? [selected, ...values] : values;
    return all.map((value) => ({ value, label: optionLabel(key, value) }));
  }, [field, key, options, selected]);

  const choose = useCallback(
    async (value: string | null) => {
      onClose();
      // Two quick taps send one PATCH.
      if (choosing.current || value === selected) return;
      const patch = buildFieldPatch(profile, field, value, options.limits.heightCm);
      if (!patch || Object.keys(patch).length === 0) return;
      choosing.current = true;
      try {
        await feedback.run(() => saveOptimistic(patch));
      } finally {
        choosing.current = false;
      }
    },
    [feedback, field, onClose, options.limits.heightCm, profile, saveOptimistic, selected],
  );

  return (
    <ChoiceSheet
      visible={visible}
      title={t(DETAIL_SPECS[field].label)}
      options={choices}
      selected={selected}
      onSelect={(value) => void choose(value)}
      onClear={() => void choose(null)}
      footer={visibilityFooter(props)}
      onClose={onClose}
    />
  );
}

/** Favorite interest: one of the interests the person already chose (nothing to pick without any). */
export function FavoriteInterestSheet(props: DetailSheetProps) {
  const { visible, profile, saveOptimistic, onClose } = props;
  const feedback = useSaveFeedback();
  const choosing = useRef(false);
  const interests = profile.interests ?? [];
  const selected = profile.favoriteInterest && interests.includes(profile.favoriteInterest) ? profile.favoriteInterest : null;
  const choices = useMemo<ChoiceOption[]>(
    () => interests.map((value) => ({ value, label: interestLabel(value) })),
    [interests],
  );

  const choose = useCallback(
    async (value: string | null) => {
      onClose();
      // Two quick taps send one PATCH.
      if (choosing.current || value === selected) return;
      choosing.current = true;
      try {
        await feedback.run(() => saveOptimistic({ favoriteInterest: value }));
      } finally {
        choosing.current = false;
      }
    },
    [feedback, onClose, saveOptimistic, selected],
  );

  return (
    <ChoiceSheet
      visible={visible}
      title={t('editProfile.row.favoriteInterest')}
      options={choices}
      emptyHint={choices.length === 0 ? t('detailsEdit.favorite.empty') : undefined}
      selected={selected}
      onSelect={(value) => void choose(value)}
      onClear={() => void choose(null)}
      footer={visibilityFooter(props)}
      onClose={onClose}
    />
  );
}
