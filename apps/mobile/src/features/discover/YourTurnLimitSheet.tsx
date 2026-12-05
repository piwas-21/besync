import React from 'react';
import { View } from 'react-native';
import { Button, Sheet, Text, useTheme } from '../../design';
import { tp, t } from '../../i18n';

interface Props {
  visible: boolean;
  /** How many conversations are waiting on you, and the most you can have at once. */
  count: number;
  cap: number;
  onClose: () => void;
  onOpenChats: () => void;
}

/** A kind stop: answer the people already waiting before starting new conversations. */
export function YourTurnLimitSheet({ visible, count, cap, onClose, onOpenChats }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('discover.yourTurn.title')} testID="your-turn-limit-sheet">
      <Text variant="headline" accessibilityLiveRegion="polite">
        {tp('discover.yourTurn.count', count, { cap })}
      </Text>
      <Text variant="body" color="textSecondary" style={{ marginTop: space.xs }}>
        {t('discover.yourTurn.body')}
      </Text>
      <View style={{ marginTop: space.xl }}>
        <Button label={t('discover.yourTurn.goToChats')} onPress={onOpenChats} />
      </View>
      <View style={{ marginTop: space.xs, alignItems: 'center' }}>
        <Button label={t('discover.yourTurn.notNow')} variant="quiet" size="sm" onPress={onClose} />
      </View>
    </Sheet>
  );
}
