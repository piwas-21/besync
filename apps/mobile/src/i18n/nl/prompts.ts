import type { Translations } from '../types';
import type { prompts as en } from '../en/prompts';

export const prompts: Translations<typeof en> = {
  'prompts.loading': 'Prompts laden…',
  'prompts.loadFailed': 'Prompts konden niet worden geladen. Probeer het opnieuw.',
  'prompts.title': 'Je prompts',
  'prompts.subtitle': 'Kies maximaal {max} prompts die laten zien wie je bent',
  'prompts.add': 'Prompt toevoegen',
  'prompts.edit': 'Prompt bewerken: {text}',
  'prompts.remove': 'Prompt verwijderen: {text}',
  'prompts.removeTitle': 'Prompt verwijderen?',
  'prompts.removeBody': 'Deze prompt wordt van je profiel verwijderd.',
  'prompts.removeConfirm': 'Verwijderen',
  'prompts.removeFailed': 'De prompt kon niet worden verwijderd.',
  'prompts.back': '← Terug',
  'prompts.cancel': '← Annuleren',
  'prompts.pickerTitle': 'Kies een prompt',
  'prompts.pickerSubtitle': 'Kies iets waardoor mensen de echte jij zien',
  'prompts.answerTitle': 'Je antwoord',
  'prompts.save': 'Opslaan',
  'prompts.saving': 'Bezig met opslaan',
  'prompts.answerLabel': 'Je antwoord',
  'prompts.answerPlaceholder': 'Schrijf je antwoord…',
  'prompts.count': '{count}/{max}',
  'prompts.tooShort': 'Je antwoord moet minstens {min} tekens hebben.',
  'prompts.saveFailed': 'Opslaan is niet gelukt. Probeer het opnieuw.',
  'prompts.coach.a11y': 'Tip: {tip}',
};
