import type { Translations } from '../types';
import type { account as en } from '../en/account';

export const account: Translations<typeof en> = {
  'account.delete.title': 'Account verwijderen',
  'account.delete.bodyPassword':
    'Je account wordt meteen gedeactiveerd en je gegevens worden na een korte wachttijd definitief verwijderd (de exacte datum zie je zodra het gelukt is). Vul je wachtwoord in en typ DELETE om te bevestigen.',
  'account.delete.bodySocial':
    'Je account wordt meteen gedeactiveerd en je gegevens worden na een korte wachttijd definitief verwijderd (de exacte datum zie je zodra het gelukt is). Je account logt in met Google of Apple: typ DELETE en bevestig daarna met dezelfde aanbieder.',
  'account.delete.passwordLabel': 'Wachtwoord',
  'account.delete.passwordPlaceholder': 'Wachtwoord',
  'account.delete.confirmLabel': 'Typ DELETE om te bevestigen',
  'account.delete.confirmPlaceholder': 'DELETE',
  'account.delete.hintPassword':
    'Aangemeld met Google of Apple en nooit een wachtwoord ingesteld? Kies "Wachtwoord vergeten?" op het inlogscherm om er eerst een in te stellen, of neem contact op met support.',
  'account.delete.hintNoSocial':
    'Bevestigen met Google of Apple kan niet in deze versie. Kies "Wachtwoord vergeten?" op het inlogscherm om eerst een wachtwoord in te stellen, of neem contact op met support.',
  'account.delete.cancel': 'Annuleren',
  'account.delete.action': 'Verwijderen',
  'account.delete.deleting': 'Verwijderen...',
  'account.delete.doneTitle': 'Account gedeactiveerd',
  'account.delete.doneWhen': 'Je gegevens worden op of na {date} definitief verwijderd.',
  'account.delete.failedTitle': 'Account verwijderen is niet gelukt',
};
