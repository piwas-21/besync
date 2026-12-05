import React, { useCallback, useMemo } from 'react';
import { t, type TranslationKey } from '../../../i18n';
import { readApiMessages } from '../../profileDetails/edit/apiMessages';
import { clampCodePoints, dropUnknownKeys } from '../../profileDetails/edit/detailsForm';
import { InterestPicker } from '../../profileDetails/edit/InterestPicker';
import { LanguageList } from '../../profileDetails/edit/LanguagePicker';
import { LookingForPicker } from '../../profileDetails/edit/LookingForPicker';
import { KeyPicker } from '../../profileDetails/edit/KeyPicker';
import { causeLabel, valueLabel } from '../../profileDetails/labels';
import { BUNDLED_PROFILE_OPTIONS } from '../../profileDetails/bundledOptions';
import { useProfileOptions } from '../../profileDetails/useProfileOptions';
import type { ProfileOptions } from '../../profileDetails/types';
import { HeightSheet } from '../height/HeightSheet';
import { buildFieldPatch, DETAIL_SPECS, type ListDetail } from './detailFields';
import { EnumDetailSheet, FavoriteInterestSheet, visibilityFooter, type DetailSheetProps as Props } from './ChoiceDetailSheets';
import { CitySheet } from './CitySheet';
import { MultiSelectSheet } from './MultiSelectSheet';
import { TextFieldSheet } from './TextFieldSheet';
import { useSaveFeedback } from './useSaveFeedback';

const LIST_HINTS: Record<ListDetail, TranslationKey> = {
  interests: 'detailsEdit.interests.hint',
  languages: 'detailsEdit.languages.hint',
  lookingFor: 'detailsEdit.lookingFor.hint',
  values: 'detailsEdit.values.hint',
  causes: 'detailsEdit.causes.hint',
};

/** The server's fixed list behind a field, or null when its keys are not a closed list. */
function fixedKeys(key: ListDetail, options: ProfileOptions): readonly string[] | null {
  if (key === 'values') return options.values;
  if (key === 'causes') return options.causes;
  return null;
}

interface PickerState {
  selected: readonly string[];
  max: number;
  onToggle: (key: string) => void;
}

/** The picker of one list field. A plain function, not a component, so the picker keeps its identity. */
function listPicker(key: ListDetail, options: ProfileOptions, state: PickerState) {
  if (key === 'interests') return <InterestPicker options={options.interests} {...state} />;
  if (key === 'languages') return <LanguageList codes={options.languages} {...state} />;
  if (key === 'values') return <KeyPicker keys={options.values} label={valueLabel} {...state} />;
  if (key === 'causes') return <KeyPicker keys={options.causes} label={causeLabel} {...state} />;
  return <LookingForPicker keys={options.lookingFor} {...state} />;
}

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
  const known = fromServer ? fixedKeys(key, options) : null;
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
      {({ selected, toggle }) => listPicker(key, options, { selected, max, onToggle: toggle })}
    </MultiSelectSheet>
  );
}
