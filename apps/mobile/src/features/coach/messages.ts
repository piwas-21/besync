import type { CoachLocale } from './types';

type MessageTable = Readonly<Record<string, string>>;

const EN: MessageTable = {
  'coach.prompt.empty': 'Add an answer so people can get to know you.',
  'coach.prompt.generic': 'Lots of people say this. What is a specific moment or detail only you would mention?',
  'coach.prompt.short': 'A little more detail makes it easier to start a conversation.',
  'coach.prompt.good': 'Nice, this gives people something to talk about.',
  'coach.prompt.long': 'This is a lot to read. Try keeping it to one or two sentences.',
  'coach.kindness.insult': 'This might come across as hurtful. Are you sure?',
  'coach.kindness.dismissive': 'This might sound dismissive. Are you sure?',
  'coach.kindness.pressure': 'This might feel pushy. Are you sure?',
};

const NL: MessageTable = {
  'coach.prompt.empty': 'Vul een antwoord in, zodat mensen je beter leren kennen.',
  'coach.prompt.generic': 'Veel mensen zeggen dit. Welk specifiek moment of detail past alleen bij jou?',
  'coach.prompt.short': 'Iets meer detail maakt het makkelijker om een gesprek te beginnen.',
  'coach.prompt.good': 'Mooi, hier kunnen mensen op reageren.',
  'coach.prompt.long': 'Dit is veel om te lezen. Probeer het bij een of twee zinnen te houden.',
  'coach.kindness.insult': 'Dit kan kwetsend overkomen. Weet je het zeker?',
  'coach.kindness.dismissive': 'Dit kan afwijzend klinken. Weet je het zeker?',
  'coach.kindness.pressure': 'Dit kan opdringerig overkomen. Weet je het zeker?',
};

const TABLES: Readonly<Record<CoachLocale, MessageTable>> = { en: EN, nl: NL };

/** Text for a message key; falls back to the key itself if unknown. */
export function getCoachMessage(key: string, locale: CoachLocale): string {
  return TABLES[locale][key] ?? key;
}
