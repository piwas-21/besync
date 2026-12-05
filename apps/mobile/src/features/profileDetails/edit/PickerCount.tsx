// design: tokens-only
import React from 'react';
import { Text, useTheme } from '../../../design';
import { t } from '../../../i18n';

interface Props {
  count: number;
  max: number;
}

/** "2/5" plus, at the limit, why the other choices are disabled. Announced politely when it changes. */
export function PickerCount({ count, max }: Readonly<Props>) {
  const { space } = useTheme();
  const full = count >= max;
  return (
    <>
      <Text variant="caption" color="textSecondary" accessibilityLiveRegion="polite" style={{ marginTop: space.xs }}>
        {t('detailsEdit.counter', { count, max })}
      </Text>
      {full ? (
        <Text variant="caption" color="textSecondary" style={{ marginTop: space.xxs }}>
          {t('detailsEdit.limit.reached', { max })}
        </Text>
      ) : null}
    </>
  );
}
