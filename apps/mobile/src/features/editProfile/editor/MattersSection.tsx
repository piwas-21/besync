import React from 'react';
import type { Profile, UpdateProfileData } from '../../../api';
import { t } from '../../../i18n';
import { SettingsGroup } from './SettingsGroup';
import { useDetailRows } from './useDetailRows';

const MATTERS_FIELDS = ['values', 'causes'] as const;

interface Props {
  profile: Profile;
  save: (patch: UpdateProfileData) => Promise<void>;
  saveOptimistic: (patch: UpdateProfileData) => Promise<boolean>;
}

/** Qualities I value and causes I care about (up to 3 each). */
export function MattersSection({ profile, save, saveOptimistic }: Readonly<Props>) {
  const details = useDetailRows({ profile, save, saveOptimistic, fields: MATTERS_FIELDS });
  return (
    <>
      <SettingsGroup title={t('editProfile.section.matters')} anchor="matters">{details.rows}</SettingsGroup>
      {details.sheet}
    </>
  );
}
