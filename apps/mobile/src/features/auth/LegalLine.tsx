import React from 'react';
import { Text } from '../../design';
import { t } from '../../i18n';

interface Props {
  onTerms: () => void;
  onPrivacy: () => void;
}

/** "By continuing, you agree to our Terms of Service and Privacy Policy." with both names as links. */
export function LegalLine({ onTerms, onPrivacy }: Readonly<Props>) {
  const link = { textDecorationLine: 'underline' as const };
  // A link name never breaks over two lines (no orphaned "Policy" with a dangling underline).
  const keepTogether = (text: string) => text.replaceAll(' ', ' ');
  return (
    <Text variant="caption" color="textSecondary" style={{ textAlign: 'center' }}>
      {t('onboarding.welcome.legalBefore')}
      <Text
        variant="caption"
        color="primary"
        accessibilityRole="link"
        onPress={onTerms}
        testID="legal-terms-link"
        style={link}
      >
        {keepTogether(t('onboarding.welcome.legalTerms'))}
      </Text>
      {t('onboarding.welcome.legalAnd')}
      <Text
        variant="caption"
        color="primary"
        accessibilityRole="link"
        onPress={onPrivacy}
        testID="legal-privacy-link"
        style={link}
      >
        {keepTogether(t('onboarding.welcome.legalPrivacy'))}
      </Text>
      {t('onboarding.welcome.legalAfter')}
    </Text>
  );
}
