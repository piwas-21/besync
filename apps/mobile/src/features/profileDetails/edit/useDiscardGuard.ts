import { useEffect, type MutableRefObject } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { t } from '../../../i18n';

/**
 * Asks before leaving a form with unsaved changes. Hooks `beforeRemove`, so the header button, the
 * swipe gesture and Android's hardware back are all covered. Keep editing is the preferred button,
 * Discard the destructive one. Set `skip.current = true` right before an intended leave (after a save).
 */
export function useDiscardGuard(dirty: boolean, skip: MutableRefObject<boolean>): void {
  const navigation = useNavigation();
  useEffect(() => {
    if (!dirty) return undefined;
    return navigation.addListener('beforeRemove', (event) => {
      if (skip.current) return;
      event.preventDefault();
      Alert.alert(t('detailsEdit.discard.title'), t('detailsEdit.discard.message'), [
        { text: t('detailsEdit.discard.confirm'), style: 'destructive', onPress: () => navigation.dispatch(event.data.action) },
        { text: t('detailsEdit.discard.keep'), style: 'default', isPreferred: true },
      ]);
    });
  }, [dirty, navigation, skip]);
}
