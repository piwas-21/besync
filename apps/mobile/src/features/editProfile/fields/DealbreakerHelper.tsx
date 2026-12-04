import React from 'react';
import { Text, useTheme } from '../../../design';
import { t } from '../../../i18n';

/**
 * One quiet line under a field that someone else can make a dealbreaker (T-214): an empty or hidden
 * answer counts as unanswered in their filter, so they will not see this profile.
 */
export function DealbreakerHelper({ field }: Readonly<{ field: string }>) {
  const { space } = useTheme();
  return (
    <Text
      testID={`dealbreaker-helper-${field}`}
      variant="caption"
      color="textSecondary"
      style={{ marginTop: space.sm }}
    >
      {t('editorV3.dealbreaker.helper')}
    </Text>
  );
}
