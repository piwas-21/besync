import type { Translations } from '../types';
import type { tabs as en } from '../en/tabs';

export const tabs: Translations<typeof en> = {
  'tabs.discover.label': 'Ontdekken',
  'tabs.discover.a11y': 'Tab mensen ontdekken',
  'tabs.likes.label': 'Likes',
  'tabs.likes.a11y': 'Tab likes',
  'tabs.likes.waiting': {
    one: 'Likes, {count} like wacht',
    other: 'Likes, {count} likes wachten',
  },
  'tabs.chat.label': 'Chats',
  'tabs.chat.a11y': 'Tab chats',
  'tabs.chat.waiting': {
    one: 'Chats, {count} wacht op jouw antwoord',
    other: 'Chats, {count} wachten op jouw antwoord',
  },
  'tabs.profile.label': 'Profiel',
  'tabs.profile.a11y': 'Tab mijn profiel',
  'nav.vault': 'De Vault',
  'nav.editPrompts': 'Mijn prompts',
  'nav.settings': 'Instellingen',
  'nav.blockedUsers': 'Geblokkeerde gebruikers',
  'nav.syncSignals': 'Sync Signals',
  'nav.publicProfile': 'Profiel',
  'nav.verification': 'Verificatie',
  'nav.help': 'Hulp en veiligheid',
};
