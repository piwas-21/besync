import React from 'react';
import { Text } from '../../design';
import { t } from '../../i18n';
import { ContactSupport } from './ContactSupport';
import { HelpSection } from './HelpSection';

/** "Still have a question?" card with the contact action. */
export function StillHaveQuestion() {
  return (
    <HelpSection title={t('help.question.title')} testID="help-question">
      <Text variant="body">{t('help.question.body')}</Text>
      <ContactSupport />
    </HelpSection>
  );
}
