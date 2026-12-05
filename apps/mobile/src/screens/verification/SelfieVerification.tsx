// design: tokens-only
/**
 * Selfie verification (Soul Verification), inline version for the verification screen:
 * initiate request -> take live selfie -> upload for face comparison.
 */

import React from 'react';
import { View } from 'react-native';
import { Button, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { FormError } from '../../features/auth/FormError';
import { useSelfieCapture } from '../../features/verification/useSelfieCapture';

interface Props {
  /** Called after the selfie was accepted for processing (server decides the final state). */
  onSubmitted: () => void;
}

export const SelfieVerification: React.FC<Props> = ({ onSubmitted }) => {
  const { space } = useTheme();
  const { start, isBusy, error } = useSelfieCapture(onSubmitted);

  return (
    <View style={{ gap: space.md }}>
      <Text variant="callout" color="textSecondary">
        {t('verification.selfie.body')}
      </Text>
      <Button label={t('verification.selfie.take')} onPress={() => void start()} loading={isBusy} />
      {error ? <FormError message={error} /> : null}
    </View>
  );
};
