import React from 'react';
import { View } from 'react-native';
import { Button, Sheet, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { filterName, filterQuestion } from './filterFields';
import type { PrefKey } from './types';

interface Props {
  /** The Premium filter that was tapped; null keeps the sheet closed. */
  prefKey: PrefKey | null;
  onClose: () => void;
  /** "See Premium": the caller closes the filters and opens the Premium screen. */
  onSeePremium: () => void;
}

/**
 * The calm explainer of a locked filter (T-228): the filter's question as the title, one sentence on
 * what it does, one that it comes with Premium. Two plain buttons. It opens only on a tap, never by itself.
 */
export function PremiumFilterSheet({ prefKey, onClose, onSeePremium }: Props) {
  const { space } = useTheme();
  return (
    <Sheet
      visible={prefKey !== null}
      onClose={onClose}
      title={prefKey ? filterQuestion(prefKey) : ''}
      closeLabel={t('common.close')}
      testID="filter-premium-sheet"
      footer={
        <View style={{ gap: space.xs }}>
          <Button label={t('discover.filters.premium.see')} testID="filter-premium-see" onPress={onSeePremium} />
          <Button label={t('discover.filters.premium.notNow')} testID="filter-premium-not-now" variant="quiet" onPress={onClose} />
        </View>
      }
    >
      {prefKey ? (
        <View style={{ gap: space.sm }}>
          <Text variant="body" testID="filter-premium-what">
            {t('discover.filters.premium.what', { name: filterName(prefKey) })}
          </Text>
          {prefKey === 'height' ? (
            <Text variant="callout" color="textSecondary" testID="filter-premium-self-reported">
              {t('discover.filters.heightSelfReported')}
            </Text>
          ) : null}
          <Text variant="body" testID="filter-premium-comes">
            {t('discover.filters.premium.comes')}
          </Text>
        </View>
      ) : null}
    </Sheet>
  );
}
