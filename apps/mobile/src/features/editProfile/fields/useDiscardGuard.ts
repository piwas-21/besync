import { useCallback } from 'react';
import { Alert } from 'react-native';
import { t } from '../../../i18n';

/**
 * Closing an editor with unsaved changes asks first. "Keep editing" is the preferred choice
 * (cancel style), "Discard" the destructive one. Without changes it closes straight away.
 */
export function useDiscardGuard(dirty: boolean, close: () => void) {
  const requestClose = useCallback(() => {
    if (!dirty) {
      close();
      return;
    }
    Alert.alert(
      t('editProfile.discard.title'),
      t('editProfile.discard.body'),
      [
        { text: t('editProfile.discard.keep'), style: 'cancel' },
        { text: t('editProfile.discard.discard'), style: 'destructive', onPress: close },
      ],
      { cancelable: true },
    );
  }, [close, dirty]);

  return { requestClose };
}
