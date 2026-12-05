import React, { useCallback, useMemo, useState } from 'react';
import type { Profile, UpdateProfileData } from '../../../api';
import { GENDER_OPTIONS } from '../../../constants/gender';
import { t } from '../../../i18n';
import { BioEditor } from '../fields/BioEditor';
import { ChoiceSheet } from '../fields/ChoiceSheet';
import { formatGender } from '../fields/formatFieldValue';
import { NameSheet } from '../fields/NameSheet';
import { useSaveFeedback } from '../fields/useSaveFeedback';
import type { ChoiceOption } from '../fields/OptionList';
import { BioCard } from './BioCard';
import { FieldRow } from './FieldRow';
import { SettingsGroup } from './SettingsGroup';
import { useDetailRows } from './useDetailRows';

type Editing = 'name' | 'gender' | 'bio' | null;

const ABOUT_FIELDS = ['interests', 'favoriteInterest', 'languages', 'starSign'] as const;

interface Props {
  profile: Profile;
  save: (patch: UpdateProfileData) => Promise<void>;
  saveOptimistic: (patch: UpdateProfileData) => Promise<boolean>;
}

/** The stored gender as the option value it matches (a legacy free-text value stays as it is). */
function selectedGender(value: string | undefined): string | null {
  const stored = value?.trim();
  if (!stored) return null;
  const known = GENDER_OPTIONS.find((option) => option.value === stored.toLowerCase());
  return known ? known.value : stored;
}

/** The Bio card, then a card with Name, Gender, Interests, Favorite interest, Languages and Star sign: each row opens its own editor that saves only that field. */
export function AboutYouSection({ profile, save, saveOptimistic }: Readonly<Props>) {
  const feedback = useSaveFeedback();
  const details = useDetailRows({ profile, save, saveOptimistic, fields: ABOUT_FIELDS });
  const [editing, setEditing] = useState<Editing>(null);
  const close = useCallback(() => setEditing(null), []);

  const saved = useCallback(() => {
    setEditing(null);
    feedback.saved();
  }, [feedback]);

  const selected = selectedGender(profile.gender);
  const genderOptions = useMemo<ChoiceOption[]>(() => {
    const options = GENDER_OPTIONS.map((option) => ({ value: option.value, label: t(option.label) }));
    // A value from before the picker stays visible and selected until the person chooses another.
    if (selected && !options.some((option) => option.value === selected)) {
      return [{ value: selected, label: formatGender(selected) ?? selected }, ...options];
    }
    return options;
  }, [selected]);

  const chooseGender = useCallback(
    async (value: string) => {
      setEditing(null);
      if (value === selected) return;
      await feedback.run(() => saveOptimistic({ gender: value }));
    },
    [feedback, saveOptimistic, selected],
  );

  return (
    <>
      <BioCard bio={profile.bio} onPress={() => setEditing('bio')} />
      <SettingsGroup title={t('editProfile.section.aboutYou')} anchor="aboutYou">
        <FieldRow
          testID="row-name"
          icon="profile"
          label={t('editProfile.row.name')}
          value={profile.displayName}
          onPress={() => setEditing('name')}
        />
        <FieldRow
          testID="row-gender"
          icon="gender"
          label={t('editProfile.row.gender')}
          value={formatGender(profile.gender)}
          onPress={() => setEditing('gender')}
        />
        {details.rows}
      </SettingsGroup>
      {details.sheet}

      <NameSheet
        visible={editing === 'name'}
        initial={profile.displayName}
        onSave={(displayName) => save({ displayName })}
        onSaved={saved}
        onClose={close}
      />
      <ChoiceSheet
        visible={editing === 'gender'}
        title={t('editProfile.row.gender')}
        options={genderOptions}
        selected={selected}
        onSelect={(value) => void chooseGender(value)}
        onClose={close}
      />
      <BioEditor
        visible={editing === 'bio'}
        initial={profile.bio ?? ''}
        onSave={(bio) => save({ bio })}
        onSaved={saved}
        onClose={close}
      />
    </>
  );
}
