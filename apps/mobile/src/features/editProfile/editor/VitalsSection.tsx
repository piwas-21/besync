import React from 'react';
import type { Profile, UpdateProfileData } from '../../../api';
import { t } from '../../../i18n';
import { SettingsGroup } from './SettingsGroup';
import { useDetailRows } from './useDetailRows';

const VITALS_FIELDS = [
  'heightCm',
  'jobTitle',
  'educationLevel',
  'homeCity',
  'exercise',
  'drinking',
  'smoking',
  'cannabis',
  'kidsHas',
  'kidsWants',
] as const;

interface Props {
  profile: Profile;
  save: (patch: UpdateProfileData) => Promise<void>;
  saveOptimistic: (patch: UpdateProfileData) => Promise<boolean>;
}

/** Height, job, education, home city and the lifestyle and family choices. */
export function VitalsSection({ profile, save, saveOptimistic }: Props) {
  const details = useDetailRows({ profile, save, saveOptimistic, fields: VITALS_FIELDS });
  return (
    <>
      <SettingsGroup title={t('editProfile.section.vitals')} anchor="vitals">{details.rows}</SettingsGroup>
      {details.sheet}
    </>
  );
}
