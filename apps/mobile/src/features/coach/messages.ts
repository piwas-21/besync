import type { CoachLocale } from './types';

type MessageTable = Readonly<Record<string, string>>;

const EN: MessageTable = {
  'coach.kindness.insult': 'This might come across as hurtful. Are you sure?',
  'coach.kindness.dismissive': 'This might sound dismissive. Are you sure?',
  'coach.kindness.pressure': 'This might feel pushy. Are you sure?',
};

const NL: MessageTable = {
  'coach.kindness.insult': 'Dit kan kwetsend overkomen. Weet je het zeker?',
  'coach.kindness.dismissive': 'Dit kan afwijzend klinken. Weet je het zeker?',
  'coach.kindness.pressure': 'Dit kan opdringerig overkomen. Weet je het zeker?',
};

const TABLES: Readonly<Record<CoachLocale, MessageTable>> = { en: EN, nl: NL };

/** Text for a message key; falls back to the key itself if unknown. */
export function getCoachMessage(key: string, locale: CoachLocale): string {
  return TABLES[locale][key] ?? key;
}
