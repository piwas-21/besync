import type { Translations } from '../types';
import type { verification as en } from '../en/verification';

export const verification: Translations<typeof en> = {
  'verification.back': 'Terug',
  'verification.failed': 'Verificatie mislukt. Probeer het opnieuw.',

  'verification.hub.intro': 'Geverifieerde profielen wekken vertrouwen. Doe beide checks om je badges te tonen.',
  'verification.hub.phone.label': 'Telefoon',
  'verification.hub.phone.hint': 'Bevestig je nummer met een eenmalige code',
  'verification.hub.phone.a11y': 'Telefoonverificatie',
  'verification.hub.selfie.label': 'Selfie',
  'verification.hub.selfie.hint': 'Vergelijk een live selfie met je profielfoto',
  'verification.hub.selfie.a11y': 'Selfieverificatie',
  'verification.hub.rowA11y': '{label}, {status}',
  'verification.status.done': 'Geverifieerd',
  'verification.status.pending': 'Verstuurd, wacht op bevestiging',
  'verification.status.todo': 'Verifiëren',

  'verification.phone.title': 'Verifieer je telefoon',
  'verification.phone.label': 'Telefoonnummer',
  'verification.phone.placeholder': '+31612345678',
  'verification.phone.invalid': 'Gebruik het internationale formaat, bijv. +31612345678',
  'verification.phone.sendFailed': 'De code kon niet worden verstuurd. Probeer het opnieuw.',
  'verification.phone.send': 'Code versturen',
  'verification.phone.channel': 'Verstuur de code via',
  'verification.phone.sms': 'SMS',
  'verification.phone.whatsapp': 'WhatsApp',
  'verification.phone.codeLabel': 'Code van 6 cijfers',
  'verification.phone.codeA11y': 'Verificatiecode',
  'verification.phone.codePlaceholder': '123456',
  'verification.phone.codeInvalid': 'Vul de code van 6 cijfers in.',
  'verification.phone.codeWrong': 'Die code klopt niet.',
  'verification.phone.verify': 'Verifiëren',
  'verification.phone.resend': 'Code opnieuw versturen',
  'verification.phone.resendIn': 'Code opnieuw versturen over {seconds}s',
  'verification.phone.change': 'Ander nummer gebruiken',

  'verification.selfie.title': 'Verifieer je selfie',
  'verification.selfie.body':
    'Maak een live selfie. We vergelijken die met je profielfoto om te bevestigen dat jij het echt bent. De selfie wordt direct na de check verwijderd.',
  'verification.selfie.take': 'Selfie maken',
  'verification.selfie.noMatch': 'We konden je selfie niet matchen. Probeer het opnieuw.',
  'verification.selfie.permissionTitle': 'Cameratoegang nodig',
  'verification.selfie.permissionBody':
    'BeSync heeft cameratoegang nodig voor je verificatieselfie. Je kunt dit aanzetten in Instellingen.',
  'verification.selfie.openSettings': 'Instellingen openen',
};
