import React from 'react';
import type { Profile } from '../../../api';
import { t } from '../../../i18n';
import { FieldRow } from './FieldRow';
import { SettingsGroup } from './SettingsGroup';

/** The most written prompts a profile can show (the prompts screen enforces it). */
export const MAX_WRITTEN_PROMPTS = 3;

interface Props {
  profile: Profile;
  /** Opens the prompts screen; it refreshes the counts when the editor regains focus. */
  onOpen: () => void;
}

/** "Written prompts n of 3" and "Voice prompt": both open the existing prompts screen. */
export function PromptsSection({ profile, onOpen }: Props) {
  const prompts = profile.prompts ?? [];
  const written = prompts.length;
  const hasVoice = prompts.some((p) => Boolean(p.voiceUrl));
  return (
    <SettingsGroup title={t('editProfile.section.prompts')}>
      <FieldRow
        testID="row-written-prompts"
        label={t('editProfile.row.writtenPrompts')}
        value={written > 0 ? t('editProfile.prompts.count', { count: written, max: MAX_WRITTEN_PROMPTS }) : null}
        onPress={onOpen}
      />
      <FieldRow
        testID="row-voice-prompt"
        label={t('editProfile.row.voicePrompt')}
        value={hasVoice ? t('editProfile.prompts.voiceAdded') : null}
        onPress={onOpen}
      />
    </SettingsGroup>
  );
}
