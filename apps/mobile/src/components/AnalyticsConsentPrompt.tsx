// design: tokens-only
/**
 * One-time, neutral analytics opt-in prompt. Shown only when analytics is configured and the
 * server has no answer yet. Both choices look the same (nothing is pre-selected or emphasised);
 * dismissing counts as "No thanks". The answer is stored server-side, so it never shows again.
 */

import React from 'react';
import { Modal, View } from 'react-native';
import { Button, Card, Text, useTheme } from '../design';
import { t } from '../i18n';
import { useAnalyticsConsent } from '../hooks/useAnalyticsConsent';

export const AnalyticsConsentPrompt: React.FC = () => {
  const { colors, space } = useTheme();
  const { available, loaded, answered, saving, setGranted } = useAnalyticsConsent();
  const [hidden, setHidden] = React.useState(false);

  const visible = available && loaded && !answered && !hidden;

  const answer = async (granted: boolean) => {
    // Hide first: a failed save simply asks again on the next launch.
    setHidden(true);
    await setGranted(granted);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => answer(false)}>
      <View style={{ flex: 1, justifyContent: 'center', padding: space.lg, backgroundColor: colors.overlay }}>
        <Card padding="lg" accessibilityViewIsModal>
          <Text variant="title2" accessibilityRole="header">
            {t('consent.title')}
          </Text>
          <Text color="textSecondary" style={{ marginTop: space.xs, marginBottom: space.lg }}>
            {t('consent.body')}
          </Text>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button
              variant="secondary"
              label={t('consent.allow')}
              accessibilityLabel={t('consent.allowA11y')}
              onPress={() => void answer(true)}
              disabled={saving}
              style={{ flex: 1, paddingHorizontal: space.sm }}
            />
            <Button
              variant="secondary"
              label={t('consent.decline')}
              onPress={() => void answer(false)}
              disabled={saving}
              style={{ flex: 1, paddingHorizontal: space.sm }}
            />
          </View>
        </Card>
      </View>
    </Modal>
  );
};
