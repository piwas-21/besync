// design: tokens-only
/** Under the pass content: busy spinner, the polite status/error lines and the legal links. */
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { LegalLink } from './LegalLink';

type FooterProps = Readonly<{
  busy: boolean;
  message: string | null;
  error: string | null;
  onTerms: () => void;
  onPrivacy: () => void;
}>;

export function PremiumFooter({ busy, message, error, onTerms, onPrivacy }: FooterProps) {
  const { colors, space } = useTheme();
  return (
    <>
      {busy && (
        <ActivityIndicator
          color={colors.primary}
          accessibilityLabel={t('premium.busy')}
          style={{ marginVertical: space.md }}
        />
      )}
      {message && (
        <Text variant="callout" color="trust" accessibilityLiveRegion="polite" style={{ marginTop: space.md }}>
          {message}
        </Text>
      )}
      {error && (
        <Text variant="callout" color="danger" accessibilityLiveRegion="polite" style={{ marginTop: space.md }}>
          {error}
        </Text>
      )}

      <View style={[styles.centerRow, { marginTop: space.xl }]}>
        <LegalLink label="premium.terms" onPress={onTerms} />
        <Text variant="caption" color="textSecondary">
          ·
        </Text>
        <LegalLink label="premium.privacy" onPress={onPrivacy} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  centerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
});
