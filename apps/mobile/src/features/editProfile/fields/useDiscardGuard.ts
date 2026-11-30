import { useCallback } from 'react';
import { Alert } from 'react-native';
import { t } from '../../../i18n';

/**
 * The one discard guard (T-198 wording and buttons): closing an editor with unsaved changes asks
 * "Discard changes?". Discard is the destructive button, "Keep editing" the preferred one (so an
 * accidental confirm keeps the draft). Without changes it closes straight away.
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
        { text: t('editProfile.discard.discard'), style: 'destructive', onPress: close },
        { text: t('editProfile.discard.keep'), style: 'default', isPreferred: true },
      ],
      { cancelable: true },
    );
  }, [close, dirty]);

  return { requestClose };
}
