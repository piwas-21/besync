import React from 'react';
import { DeleteAccountModal } from '../../components/DeleteAccountModal';
import { SettingRow } from '../../components/SettingRow';
import { useAuth } from '../../contexts/AuthContext';
import { t } from '../../i18n';
import { confirmSignOut } from './confirmSignOut';
import { SettingsSection } from './SettingsSection';

/** Sign out and delete account. Both are confirms, so they stay native. */
export function AccountSettings() {
  const { logout } = useAuth();
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const handleLogout = () => confirmSignOut(logout);

  return (
    <SettingsSection title={t('settings.section.account')}>
      <SettingRow icon="log-out" label={t('settings.signOut.label')} onPress={handleLogout} />
      <SettingRow
        icon="alert-triangle"
        label={t('settings.delete.label')}
        subtitle={t('settings.delete.sub')}
        onPress={() => setDeleteOpen(true)}
        destructive
      />
      <DeleteAccountModal visible={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </SettingsSection>
  );
}
