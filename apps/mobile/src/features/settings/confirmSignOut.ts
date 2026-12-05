import { Alert } from 'react-native';
import { t } from '../../i18n';

/** The one sign-out confirm (Settings and the Profile tab): Cancel, or a destructive Sign out that runs `onConfirm`. */
export function confirmSignOut(onConfirm: () => void | Promise<void>): void {
  Alert.alert(t('settings.signOut.title'), t('settings.signOut.message'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('settings.signOut.label'), style: 'destructive', onPress: () => void onConfirm() },
  ]);
}
