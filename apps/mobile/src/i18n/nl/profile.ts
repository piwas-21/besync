import type { Translations } from '../types';
import type { profile as en } from '../en/profile';

export const profile: Translations<typeof en> = {
  'intention.badgeA11y': 'Zoekt: {label}',
  'profile.loading': 'Je profiel wordt geladen',
  'profile.loadFailed.title': 'Je profiel kon niet worden geladen',
  'profile.loadFailed.body': 'Controleer je verbinding en probeer het opnieuw.',
  'profile.retry': 'Probeer opnieuw',
  'profile.create.title': 'Maak je profiel',
  'profile.create.body': 'Stel je profiel in om met anderen te synchroniseren',
  'profile.create.cta': 'Profiel maken',
  'profile.account': 'Account',
  'profile.email': 'E-mail',
  'profile.signOut': 'Uitloggen',
  'profile.signOutLabel': 'Uitloggen',
  'profile.signOutFailed': 'Uitloggen is niet gelukt. Probeer het opnieuw.',
  'profile.age': { one: '{count} jaar oud', other: '{count} jaar oud' },
  'profile.header.settings': 'Instellingen',
  'profile.header.settings.hint': 'Meldingen, privacy en geblokkeerde gebruikers',
  'profile.verify.get': 'Laat je verifiëren', // NL: owner check
  'profile.verify.get.body': 'Met een snelle selfie zien mensen dat je echt bent.', // NL: owner check
  'profile.verify.done.body': 'De badge staat op je profiel.', // NL: owner check
  'profile.counters.likes': 'Likes over vandaag', // NL: owner check
  'profile.counters.signals': 'Sync Signals over vandaag', // NL: owner check
  'profile.counters.a11y': '{label}: {remaining} van {limit}', // NL: owner check
  'profile.counters.unknown': '{label}: niet beschikbaar', // NL: owner check
  'profile.counters.valueUnknown': '–',
  'profile.row.edit': 'Profiel bewerken',
  'profile.row.edit.hint': 'Werk je gegevens bij',
  'profile.row.prompts': 'Mijn prompts',
  'profile.row.prompts.hint': 'Laat zien wie je echt bent',
  'profile.row.signals': 'Sync Signals',
  'profile.row.signals.hint': 'Berichten die mensen je stuurden',
  'profile.row.passes': 'Premium',
  'profile.row.passes.hint': 'Eenmalige passen, geen automatische verlenging',
  'profile.row.vault': 'De Vault',
  'profile.row.vault.hint': 'Beheer je dealbreakers',
};
