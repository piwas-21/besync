import React, { useCallback, useMemo, useRef } from 'react';
import type { Profile, UpdateProfileData } from '../../../api';
import { useToast } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import { readApiMessages } from '../../profileDetails/edit/apiMessages';
import { clampCodePoints, parseHeight } from '../../profileDetails/edit/detailsForm';
import { InterestPicker } from '../../profileDetails/edit/InterestPicker';
import { LanguageList } from '../../profileDetails/edit/LanguagePicker';
import { LookingForPicker } from '../../profileDetails/edit/LookingForPicker';
import { KeyPicker } from '../../profileDetails/edit/KeyPicker';
import { causeLabel, interestLabel, optionLabel, valueLabel } from '../../profileDetails/labels';
import type { EnumField } from '../../profileDetails/types';
import { useProfileOptions } from '../../profileDetails/useProfileOptions';
import { buildFieldPatch, DETAIL_SPECS, type DetailField, type ListDetail, type TextDetail } from './detailFields';
import { ChoiceSheet } from './ChoiceSheet';
import { MultiSelectSheet } from './MultiSelectSheet';
import type { ChoiceOption } from './OptionList';
import { TextFieldSheet } from './TextFieldSheet';

interface Props {
  field: DetailField;
  visible: boolean;
  profile: Profile;
  save: (patch: UpdateProfileData) => Promise<void>;
  saveOptimistic: (patch: UpdateProfileData) => Promise<boolean>;
  onClose: () => void;
}

const LIST_HINTS: Record<ListDetail, TranslationKey> = {
  interests: 'detailsEdit.interests.hint',
  languages: 'detailsEdit.languages.hint',
  lookingFor: 'detailsEdit.lookingFor.hint',
  values: 'detailsEdit.values.hint',
  causes: 'detailsEdit.causes.hint',
};

/** The focused editor of one details row: a choice list, a text sheet, the height sheet or a multi-select. */
export function DetailSheet(props: Props) {
  const kind = DETAIL_SPECS[props.field].kind;
  if (kind === 'enum') return <EnumDetailSheet {...props} />;
  if (kind === 'list') return <ListDetailSheet {...props} />;
  if (kind === 'favorite') return <FavoriteInterestSheet {...props} />;
  return <TextDetailSheet {...props} />;
}

function useSavedToast() {
  const toast = useToast();
  return useCallback(
    (ok: boolean) =>
      toast.show(ok ? { message: t('toast.saved'), tone: 'success' } : { message: t('editProfile.saveFailed'), tone: 'error' }),
    [toast],
  );
}

/** Single choice: tapping an option saves it at once and rolls back with an error toast on failure. */
function EnumDetailSheet({ field, visible, profile, saveOptimistic, onClose }: Props) {
  const options = useProfileOptions();
  const showResult = useSavedToast();
  const choosing = useRef(false);
  const key = field as EnumField;
  const selected = profile[key] ?? null;
  const choices = useMemo<ChoiceOption[]>(() => {
    const values = options.enums[key];
    // A stored key this build does not list stays visible (humanized) and selected.
    const all = selected && !values.includes(selected) ? [selected, ...values] : values;
    return all.map((value) => ({ value, label: optionLabel(key, value) }));
  }, [key, options, selected]);

  const choose = useCallback(
    async (value: string | null) => {
      onClose();
      // Two quick taps send one PATCH.
      if (choosing.current || value === selected) return;
      const patch = buildFieldPatch(profile, field, value, options.limits.heightCm);
      if (!patch || Object.keys(patch).length === 0) return;
      choosing.current = true;
      try {
        showResult(await saveOptimistic(patch));
      } finally {
        choosing.current = false;
      }
    },
    [field, onClose, options.limits.heightCm, profile, saveOptimistic, selected, showResult],
  );

  return (
    <ChoiceSheet
      visible={visible}
      title={t(DETAIL_SPECS[field].label)}
      options={choices}
      selected={selected}
      onSelect={(value) => void choose(value)}
      onClear={() => void choose(null)}
      onClose={onClose}
    />
  );
}

/** Favorite interest: one of the interests the person already chose (nothing to pick without any). */
function FavoriteInterestSheet({ visible, profile, saveOptimistic, onClose }: Props) {
  const showResult = useSavedToast();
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
        showResult(await saveOptimistic({ favoriteInterest: value }));
      } finally {
        choosing.current = false;
      }
    },
    [onClose, saveOptimistic, selected, showResult],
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
      onClose={onClose}
    />
  );
}

/** Job, home city and height: one field, Save, inline validation. */
function TextDetailSheet({ field, visible, profile, save, onClose }: Props) {
  const { limits } = useProfileOptions();
  const showResult = useSavedToast();
  const isHeight = field === 'heightCm';
  const max = isHeight ? 3 : limits[field === 'jobTitle' ? 'jobTitle' : 'homeCity'];
  const initial = isHeight
    ? profile.heightCm == null
      ? ''
      : String(profile.heightCm)
    : (profile[field as TextDetail] ?? '');

  const onSave = useCallback(
    async (text: string) => {
      const patch = buildFieldPatch(profile, field, text, limits.heightCm);
      if (patch && Object.keys(patch).length > 0) await save(patch);
    },
    [field, limits.heightCm, profile, save],
  );
  const validate = useCallback(
    (text: string) =>
      isHeight && !parseHeight(text, limits.heightCm).ok ? t('detailsEdit.height.invalid', limits.heightCm) : null,
    [isHeight, limits.heightCm],
  );
  const transform = useCallback(
    (text: string) => (isHeight ? text.replace(/[^\d]/g, '').slice(0, 3) : clampCodePoints(text, max)),
    [isHeight, max],
  );

  return (
    <TextFieldSheet
      visible={visible}
      title={t(DETAIL_SPECS[field].label)}
      initial={initial}
      placeholder={t(isHeight ? 'detailsEdit.height.placeholder' : field === 'jobTitle' ? 'detailsEdit.job.placeholder' : 'detailsEdit.city.placeholder')}
      transform={transform}
      validate={validate}
      counterMax={isHeight ? undefined : max}
      keyboardType={isHeight ? 'number-pad' : 'default'}
      maxLength={isHeight ? 3 : undefined}
      autoCapitalize={field === 'homeCity' ? 'words' : isHeight ? 'none' : 'sentences'}
      onSave={onSave}
      readError={readApiMessages}
      onSaved={() => {
        onClose();
        showResult(true);
      }}
      onClose={onClose}
    />
  );
}

/** Interests, languages, what I look for: the existing picker, "n of max", Save off until changed. */
function ListDetailSheet({ field, visible, profile, save, onClose }: Props) {
  const options = useProfileOptions();
  const showResult = useSavedToast();
  const key = field as ListDetail;
  const max = options.limits[key];

  const onSave = useCallback(
    async (selected: string[]) => {
      const patch = buildFieldPatch(profile, field, selected, options.limits.heightCm);
      if (!patch || Object.keys(patch).length === 0) return;
      // The server clears a favorite whose interest was removed; the editor shows that at once.
      const favorite = profile.favoriteInterest;
      const dropsFavorite = field === 'interests' && !!favorite && !selected.includes(favorite);
      await save(dropsFavorite ? { ...patch, favoriteInterest: null } : patch);
    },
    [field, options.limits.heightCm, profile, save],
  );

  return (
    <MultiSelectSheet
      visible={visible}
      title={t(DETAIL_SPECS[field].label)}
      hint={t(LIST_HINTS[key], { max })}
      initial={profile[key] ?? []}
      max={max}
      onSave={onSave}
      readError={readApiMessages}
      onSaved={() => {
        onClose();
        showResult(true);
      }}
      onClose={onClose}
    >
      {({ selected, toggle }) =>
        key === 'interests' ? (
          <InterestPicker options={options.interests} selected={selected} max={max} onToggle={toggle} />
        ) : key === 'languages' ? (
          <LanguageList codes={options.languages} selected={selected} max={max} onToggle={toggle} />
        ) : key === 'values' ? (
          <KeyPicker keys={options.values} label={valueLabel} selected={selected} max={max} onToggle={toggle} />
        ) : key === 'causes' ? (
          <KeyPicker keys={options.causes} label={causeLabel} selected={selected} max={max} onToggle={toggle} />
        ) : (
          <LookingForPicker keys={options.lookingFor} selected={selected} max={max} onToggle={toggle} />
        )
      }
    </MultiSelectSheet>
  );
}
