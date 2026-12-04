import React from 'react';
import { useAuth } from '../../../contexts/AuthContext';
import { t } from '../../../i18n';
import { FieldRow } from './FieldRow';
import { SettingsGroup } from './SettingsGroup';

interface Props {
  /** Opens the verification hub. */
  onOpen: () => void;
}

/** The two checks of the hub: phone, and the photo or Soul ID selfie. */
function verificationProgress(user: { phoneVerified?: boolean; photoVerified?: boolean; soulIdVerified?: boolean } | null | undefined) {
  const done = (user?.phoneVerified ? 1 : 0) + (user?.photoVerified || user?.soulIdVerified ? 1 : 0);
  return { done, total: 2 };
}

/** One row with the verification status and a link to the hub, so the person sees it where they edit. */
export function VerificationSection({ onOpen }: Readonly<Props>) {
  const { user } = useAuth();
  const { done, total } = verificationProgress(user);
  const value =
    done >= total
      ? t('editorV3.verification.done')
      : done > 0
        ? t('editorV3.verification.partial', { done, total })
        : null;
  return (
    <SettingsGroup title={t('editorV3.section.verification')}>
      <FieldRow
        testID="row-verification"
        icon="verified"
        label={t('editorV3.verification.row')}
        value={value}
        placeholder={t('editorV3.verification.none')}
        onPress={onOpen}
      />
    </SettingsGroup>
  );
}
