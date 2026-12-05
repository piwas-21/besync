import React from 'react';
import type { Profile, UpdateProfileData } from '../../../api';
import { t } from '../../../i18n';
import { GroupLabel } from './GroupLabel';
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
export function VitalsSection({ profile, save, saveOptimistic }: Readonly<Props>) {
  const details = useDetailRows({ profile, save, saveOptimistic, fields: VITALS_FIELDS });
  // "Has kids" and "Wants kids" stay two rows (each opens its own sheet and saves its own key),
  // grouped under one "Kids" sub-header so the pair reads as one topic.
  const rows = details.rows.flatMap((row) =>
    row.key === 'kidsHas' ? [<GroupLabel key="kids-label" testID="group-kids" title={t('editorV3.group.kids')} />, row] : [row],
  );
  return (
    <>
      <SettingsGroup title={t('editProfile.section.vitals')} anchor="vitals">{rows}</SettingsGroup>
      {details.sheet}
    </>
  );
}
