// design: tokens-only
/**
 * BeSync Terms of Service Screen
 *
 * R3.2: Terms of Service accessible from Settings and Registration.
 */

import React from 'react';
import { TERMS_DOCUMENT } from '../../features/legal/documents';
import { LegalDocumentView } from '../../features/legal/LegalDocumentView';

interface TermsScreenProps {
  navigation?: any;
}

export const TermsOfServiceScreen: React.FC<TermsScreenProps> = ({ navigation }) => (
  <LegalDocumentView document={TERMS_DOCUMENT} onBack={() => navigation?.goBack()} />
);
