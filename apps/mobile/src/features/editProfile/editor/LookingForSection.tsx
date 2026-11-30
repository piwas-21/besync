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

interface Props {
  profile: Profile;
  saveOptimistic: (patch: UpdateProfileData) => Promise<boolean>;
}

/** "Looking for": the intention (datingMode), chosen from a list with a line of explanation each. */
export function LookingForSection({ profile, saveOptimistic }: Props) {
  const toast = useToast();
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
      </SettingsGroup>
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
