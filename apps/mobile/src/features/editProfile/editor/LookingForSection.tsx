import React, { useCallback, useMemo, useState } from 'react';
import type { Profile, UpdateProfileData } from '../../../api';
import type { DatingMode } from '../../../constants/intentionBadge';
import { useToast } from '../../../design';
import { t } from '../../../i18n';
import { ChoiceSheet } from '../fields/ChoiceSheet';
import { formatIntention } from '../fields/formatFieldValue';
import { intentionChoices } from '../fields/IntentionOptionList';
import { FieldRow } from './FieldRow';
import { SettingsGroup } from './SettingsGroup';
import { useDetailRows } from './useDetailRows';

const LOOKING_FIELDS = ['lookingFor'] as const;

interface Props {
  profile: Profile;
  save: (patch: UpdateProfileData) => Promise<void>;
  saveOptimistic: (patch: UpdateProfileData) => Promise<boolean>;
}

/** "Looking for": the intention (datingMode) from a list with a line of explanation each, then what I look for. */
export function LookingForSection({ profile, save, saveOptimistic }: Props) {
  const toast = useToast();
  const details = useDetailRows({ profile, save, saveOptimistic, fields: LOOKING_FIELDS });
  const [open, setOpen] = useState(false);
  const options = useMemo(() => intentionChoices(), []);

  const choose = useCallback(
    async (value: string) => {
      setOpen(false);
      if (value === profile.datingMode) return;
      const ok = await saveOptimistic({ datingMode: value as DatingMode });
      toast.show(ok ? { message: t('toast.saved'), tone: 'success' } : { message: t('editProfile.saveFailed'), tone: 'error' });
    },
    [profile.datingMode, saveOptimistic, toast],
  );

  return (
    <>
      <SettingsGroup title={t('editProfile.section.lookingFor')}>
        <FieldRow
          testID="row-intention"
          label={t('editProfile.row.intention')}
          value={formatIntention(profile.datingMode)}
          onPress={() => setOpen(true)}
        />
        {details.rows}
      </SettingsGroup>
      {details.sheet}
      <ChoiceSheet
        visible={open}
        title={t('editProfile.row.intention')}
        options={options}
        selected={profile.datingMode ?? null}
        onSelect={(value) => void choose(value)}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
