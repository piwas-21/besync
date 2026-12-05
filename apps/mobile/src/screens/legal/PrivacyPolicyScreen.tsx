// design: tokens-only
/**
 * BeSync Privacy Policy Screen
 *
 * R3.1: GDPR compliant privacy policy accessible from Settings and Registration.
 */

import React from 'react';
import { PRIVACY_DOCUMENT } from '../../features/legal/documents';
import { LegalDocumentView } from '../../features/legal/LegalDocumentView';

interface PrivacyPolicyScreenProps {
  navigation?: any;
}

export const PrivacyPolicyScreen: React.FC<PrivacyPolicyScreenProps> = ({ navigation }) => (
  <LegalDocumentView document={PRIVACY_DOCUMENT} onBack={() => navigation?.goBack()} />
);
