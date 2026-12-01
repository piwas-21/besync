import React, { useCallback, useMemo, useRef } from 'react';
import type { Profile, UpdateProfileData } from '../../../api';
import { t, type TranslationKey } from '../../../i18n';
import { readApiMessages } from '../../profileDetails/edit/apiMessages';
import { clampCodePoints, dropUnknownKeys } from '../../profileDetails/edit/detailsForm';
import { InterestPicker } from '../../profileDetails/edit/InterestPicker';
import { LanguageList } from '../../profileDetails/edit/LanguagePicker';
import { LookingForPicker } from '../../profileDetails/edit/LookingForPicker';
import { KeyPicker } from '../../profileDetails/edit/KeyPicker';
import { causeLabel, interestLabel, optionLabel, valueLabel } from '../../profileDetails/labels';
import type { EnumField } from '../../profileDetails/types';
import { BUNDLED_PROFILE_OPTIONS } from '../../profileDetails/bundledOptions';
import { useProfileOptions } from '../../profileDetails/useProfileOptions';
import { HeightSheet } from '../height/HeightSheet';
import { buildFieldPatch, DETAIL_SPECS, FILTERABLE_DETAIL_FIELDS, PREFER_NOT_TO_SAY_FIELDS, type DetailField, type ListDetail } from './detailFields';
import { ChoiceSheet } from './ChoiceSheet';
import { CitySheet } from './CitySheet';
import { DealbreakerHelper } from './DealbreakerHelper';
import { MultiSelectSheet } from './MultiSelectSheet';
import type { ChoiceOption } from './OptionList';
import { TextFieldSheet } from './TextFieldSheet';
import { useSaveFeedback } from './useSaveFeedback';
import { VisibilityToggle } from './VisibilityToggle';
import { PREFER_NOT_TO_SAY } from '../../profileDetails/types';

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
  if (kind === 'height') return <HeightSheet {...props} />;
  if (props.field === 'homeCity') return <CitySheet {...props} />;
  return <TextDetailSheet {...props} />;
}

/**
 * The "Show on profile" switch of a details row, at the bottom of its sheet, and for a field a
 * filter can name, the quiet line about dealbreakers.
 */
function visibilityFooter({ field, profile, saveOptimistic }: Props) {
  return (
    <>
      <VisibilityToggle field={field} label={t(DETAIL_SPECS[field].label)} profile={profile} saveOptimistic={saveOptimistic} />
      {FILTERABLE_DETAIL_FIELDS.includes(field) ? <DealbreakerHelper field={field} /> : null}
    </>
  );
}

/** Single choice: tapping an option saves it at once and rolls back with an error toast on failure. */
function EnumDetailSheet(props: Props) {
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
function FavoriteInterestSheet(props: Props) {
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

/** Job title: one field, Save, inline validation (height and home city have their own sheets). */
function TextDetailSheet(props: Props) {
  const { field, visible, profile, save, onClose } = props;
  const { limits } = useProfileOptions();
  const feedback = useSaveFeedback();
  const max = limits.jobTitle;

  const onSave = useCallback(
    async (text: string) => {
      const patch = buildFieldPatch(profile, field, text, limits.heightCm);
      if (patch && Object.keys(patch).length > 0) await save(patch);
    },
    [field, limits.heightCm, profile, save],
  );
  const transform = useCallback((text: string) => clampCodePoints(text, max), [max]);

  return (
    <TextFieldSheet
      visible={visible}
      title={t(DETAIL_SPECS[field].label)}
      initial={profile.jobTitle ?? ''}
      placeholder={t('detailsEdit.job.placeholder')}
      transform={transform}
      counterMax={max}
      autoCapitalize="sentences"
      onSave={onSave}
      readError={readApiMessages}
      onSaved={() => {
        onClose();
        feedback.saved();
      }}
      onClose={onClose}
      footer={visibilityFooter(props)}
    />
  );
}

/** Interests, languages, what I look for: the existing picker, "n of max", Save off until changed. */
function ListDetailSheet(props: Props) {
  const { field, visible, profile, save, onClose } = props;
  const options = useProfileOptions();
  const feedback = useSaveFeedback();
  const key = field as ListDetail;
  const max = options.limits[key];
  // Values and causes are fixed server lists: a stored key the list no longer knows is dropped
  // from the draft and from what is sent (the server answers 400 for it).
  // Only the server's list may drop a key: the bundled copy can be older than the server.
  const fromServer = options !== BUNDLED_PROFILE_OPTIONS;
  const known: readonly string[] | null = !fromServer
    ? null
    : key === 'values'
      ? options.values
      : key === 'causes'
        ? options.causes
        : null;
  const initial = useMemo(
    () => (known ? dropUnknownKeys(profile[key] ?? [], known) : (profile[key] ?? [])),
    [known, profile, key],
  );

  const onSave = useCallback(
    async (draft: string[]) => {
      const selected = known ? dropUnknownKeys(draft, known) : draft;
      const patch = buildFieldPatch(profile, field, selected, options.limits.heightCm);
      if (!patch || Object.keys(patch).length === 0) return;
      // The server clears a favorite whose interest was removed; the editor shows that at once.
      const favorite = profile.favoriteInterest;
      const dropsFavorite = field === 'interests' && !!favorite && !selected.includes(favorite);
      await save(dropsFavorite ? { ...patch, favoriteInterest: null } : patch);
    },
    [field, known, options.limits.heightCm, profile, save],
  );

  return (
    <MultiSelectSheet
      visible={visible}
      title={t(DETAIL_SPECS[field].label)}
      hint={t(LIST_HINTS[key], { max })}
      initial={initial}
      max={max}
      onSave={onSave}
      readError={readApiMessages}
      onSaved={() => {
        onClose();
        feedback.saved();
      }}
      onClose={onClose}
      footer={visibilityFooter(props)}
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
