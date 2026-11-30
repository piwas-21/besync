import { Alert } from 'react-native';
import { t } from '../../../i18n';

/**
 * The one-line question before a change that costs the verified badge. "Keep current photo" is the
 * preferred (cancel-style) choice; leaving the dialog any other way also keeps it.
 */
export function confirmMainPhotoChange(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      t('editProfile.photos.verified.title'),
      t('editProfile.photos.verified.body'),
      [
        { text: t('editProfile.photos.verified.keep'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('editProfile.photos.verified.change'), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
