import type { Translations } from '../types';
import type { errors as en } from '../en/errors';

export const errors: Translations<typeof en> = {
  'errors.report.limit': 'Je hebt de laatste tijd veel meldingen gedaan. Probeer het later opnieuw.',
  'errors.upload.failed': 'Uploaden mislukt ({status})',
  'errors.image.unsupported': 'Dit afbeeldingstype wordt niet ondersteund. Kies een JPEG-, PNG-, WebP- of HEIC-foto.',

  'errors.generic': 'Er ging iets mis. Probeer het opnieuw.',
  'errors.connection': 'We konden BeSync niet bereiken. Controleer je verbinding en probeer het opnieuw.',
  'errors.social.tokenReused': 'Deze aanmelding is al gebruikt. Meld je opnieuw aan.',
  'errors.social.nonceInvalid': 'De aanmelding is verlopen of klopte niet. Probeer het opnieuw.',
  'errors.social.nonceRequired': 'Werk de app bij om verder te gaan.',
  'errors.social.incomplete': 'Aanmelden met {provider} is niet voltooid. Probeer het opnieuw.',
  'errors.social.emailNotVerified': 'Je e-mailadres bij {provider} is niet geverifieerd. Verifieer het bij {provider} en probeer het opnieuw.',
  'errors.social.emailNotShared': '{provider} heeft geen e-mailadres gedeeld. Geef BeSync toegang tot je e-mailadres en probeer het opnieuw.',
  'errors.social.notVerified': 'Aanmelden met {provider} kon niet worden geverifieerd. Probeer het opnieuw.',
  'errors.social.accountExists': 'Er bestaat al een account met dit e-mailadres. Meld je aan met je wachtwoord.',
  'errors.social.unavailable': 'Aanmelden met {provider} is nu niet beschikbaar.',
  'errors.social.emailNeeded': 'We hebben je e-mailadres nodig om je account aan te maken. Geef toegang tot je e-mailadres in je {provider}-instellingen en probeer het opnieuw.',
  'errors.social.inactive': 'Dit account is niet actief. Neem contact op met de support als je denkt dat dit een vergissing is.',
  'errors.social.tooMany': 'Te veel pogingen. Wacht een paar minuten en probeer het opnieuw.',
  'errors.deletion.incomplete': 'Bevestigen met {provider} is niet voltooid. Probeer het opnieuw.',
  'errors.deletion.tooMany': 'Te veel pogingen. Wacht even en probeer het opnieuw.',
  'errors.chat.unavailable': 'Dit gesprek is niet beschikbaar.', // NL: owner check
  'errors.chat.loadMessages': 'Berichten laden is niet gelukt', // NL: owner check
  'errors.chat.joinRetrying': 'Deelnemen aan het gesprek is niet gelukt. Opnieuw proberen...', // NL: owner check
  'errors.chat.joinFailed': 'Deelnemen aan het gesprek is niet gelukt. Controleer je verbinding.', // NL: owner check
  'errors.chat.offline': 'Je bent offline. Opnieuw verbinden...', // NL: owner check
};
