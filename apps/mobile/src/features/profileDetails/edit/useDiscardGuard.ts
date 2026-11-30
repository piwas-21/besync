import { Alert } from 'react-native';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { t } from '../../../i18n';

/**
 * Asks before leaving a form with `dirty` changes. `usePreventRemove` also blocks the native iOS
 * swipe-down of a modal (a plain `beforeRemove` listener cannot), and covers the header button and
 * Android's hardware back. Keep editing is the preferred button, Discard the destructive one.
 * After a save pass `dirty = false` (state) and leave in an effect, so the prevention is already lifted.
 */
export function useDiscardGuard(dirty: boolean): void {
  const navigation = useNavigation();
  usePreventRemove(dirty, ({ data }) => {
    Alert.alert(t('detailsEdit.discard.title'), t('detailsEdit.discard.message'), [
      {
        text: t('detailsEdit.discard.confirm'),
        style: 'destructive',
        onPress: () => navigation.dispatch(data.action),
      },
      { text: t('detailsEdit.discard.keep'), style: 'default', isPreferred: true },
    ]);
  });
}
